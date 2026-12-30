#!/usr/bin/env python3
"""Transform archived official keyless World Bank replies; fail closed on cross-check mismatch."""
import argparse,hashlib,json,math,re
from pathlib import Path
from datetime import datetime,timezone

ROOT=Path(__file__).resolve().parent
CATALOG_URL='https://api.worldbank.org/v2/country?format=json&per_page=400&page=1'
BULK_URL='https://api.worldbank.org/v2/country/all/indicator/TM.VAL.MRCH.CD.WT;SN.ITK.DEFC.ZS;SN.ITK.MSFI.ZS?source=2&format=json&mrnev=1&per_page=1000&page=1'
PAIR_URL='https://api.worldbank.org/v2/country/{country}/indicator/{indicator}?source=2&format=json&mrnev=1&per_page=10&page=1'
LICENSE='CC BY 4.0'
LICENSE_URL='https://creativecommons.org/licenses/by/4.0/'
WB_TERMS='https://www.worldbank.org/ext/en/legal/terms-conditions/datasets'
FAO_TERMS='https://www.fao.org/contact-us/terms/db-terms-of-use/en'
DEFINITIONS={
'TM.VAL.MRCH.CD.WT':('Merchandise imports (current US$)','current US$','World Trade Organization (WTO)','Annual all-merchandise import value at current prices, generally CIF; not product-level imports, stock, demand or shortage.'),
'SN.ITK.DEFC.ZS':('Prevalence of undernourishment (% of population)','% of population','Food and Agriculture Organization of the United Nations (FAO)','Annual national model-based prevalence, generally national three-year moving averages; reported 2.5 may indicate below 2.5%. Not current acute insecurity or province-level condition.'),
'SN.ITK.MSFI.ZS':('Prevalence of moderate or severe food insecurity in the population (%)','% of population','Food and Agriculture Organization of the United Nations (FAO)','Annual national experience-based household/population estimate; not current acute insecurity or commodity shortage.'),
}
PAIRS=(('AFG','TM.VAL.MRCH.CD.WT'),('AFG','SN.ITK.DEFC.ZS'),('AFG','SN.ITK.MSFI.ZS'),('PAK','TM.VAL.MRCH.CD.WT'))

class SourceError(ValueError):pass

def read_blob(path,url,cap):
    with path.open('rb') as handle:raw=handle.read(cap+1)
    if len(raw)>cap:raise SourceError('oversize archived response')
    data=json.loads(raw)
    if not isinstance(data,list) or len(data)!=2 or not isinstance(data[0],dict) or not isinstance(data[1],list):raise SourceError('source shape')
    meta,rows=data
    if str(meta.get('page'))!='1' or str(meta.get('pages'))!='1' or str(meta.get('total'))!=str(len(rows)):raise SourceError('incomplete or unexpected pagination')
    return meta,rows,{'url':url,'bytes':len(raw),'sha256':hashlib.sha256(raw).hexdigest(),'page':1,'rows':len(rows)}

def area_catalog(rows):
    areas={};by3={};aggregate={}
    for row in rows:
        code2,code3,label,region=row['iso2Code'],row['id'],row['name'],row['region']
        if code2 in areas or code2 in aggregate or code3 in by3:raise SourceError('duplicate economy code')
        if region['id']=='NA' and region['value']=='Aggregates':aggregate[code2]=code3;continue
        if region['id']=='NA' or region['value']=='Aggregates':raise SourceError('ambiguous aggregate')
        if not re.fullmatch(r'[A-Z]{2}',code2) or not re.fullmatch(r'[A-Z]{3}',code3):raise SourceError('invalid WB economy code')
        note='World Bank economy code; ISO where assigned; not a sovereignty or map geometry assertion.'
        if code2=='XK':note='World Bank Kosovo economy code; not an official ISO 3166 code.'
        if code2=='JG':note='World Bank Channel Islands combined economy code; not an official ISO 3166 code or Jersey/Guernsey separately.'
        areas[code2]={'wbEconomyCode2':code2,'wbEconomyCode3':code3,'economyLabel':label,'wbRegionCode':region['id'],'wbRegionLabel':region['value'].strip(),'codeNote':note}
        by3[code3]=code2
    return areas,by3,aggregate

def identity(row):return (row['country']['id'],row['countryiso3code'],row['indicator']['id'])
def fingerprint(row):return (identity(row),row['date'],row['value'],row.get('obs_status'),row.get('decimal'),row.get('unit'))

def extract(catalog_rows,data_rows,reference_year):
    areas,by3,aggregate=area_catalog(catalog_rows);reported={};raw_index={};excluded=0;blank_aggregate_codes=0
    for row in data_rows:
        code2,code3,series=identity(row)
        if series not in DEFINITIONS:raise SourceError('unexpected indicator')
        if code2 in aggregate:
            if code3 not in ('',aggregate[code2]):raise SourceError('aggregate code mismatch')
            excluded+=1;blank_aggregate_codes+=int(not code3);continue
        if code2 not in areas or by3.get(code3)!=code2:raise SourceError('unknown or mismatched nonaggregate economy')
        key=(code2,series)
        if key in reported:raise SourceError('duplicate latest observation')
        year=row['date'];value=row['value'];unit=DEFINITIONS[series][1]
        if not re.fullmatch(r'\d{4}',year) or not 1960<=int(year)<=reference_year:raise SourceError('invalid reference year')
        if value is not None and (isinstance(value,bool) or not isinstance(value,(int,float)) or not math.isfinite(value) or value<0 or (series.startswith('SN.') and value>100)):raise SourceError('invalid observed value')
        raw_index[(code3,series)]=row
        reported[key]={'status':'reported' if value is not None else 'not_reported','referenceYear':int(year),'value':value,'unit':unit,'rawUnit':row.get('unit') or None,'sourceFlag':row.get('obs_status') or None,'decimal':row.get('decimal')}
    data={}
    for code,a in sorted(areas.items()):
        data[code]={**a,'observations':{series:reported.get((code,series),{'status':'not_in_source','referenceYear':None,'value':None,'unit':definition[1],'rawUnit':None,'sourceFlag':None,'decimal':None}) for series,definition in DEFINITIONS.items()}}
    return data,raw_index,len(aggregate),excluded,blank_aggregate_codes

def crosscheck(raw_index, revision, directory):
    receipts=[]
    for country,series in PAIRS:
        meta,rows,receipt=read_blob(directory/f'{country}-{series}.json',PAIR_URL.format(country=country,indicator=series),65536)
        if meta.get('lastupdated')!=revision or len(rows)!=1 or (country,series) not in raw_index or fingerprint(rows[0])!=fingerprint(raw_index[(country,series)]):raise SourceError(f'disputed observation mismatch {country} {series}; do not publish')
        receipts.append({**receipt,'countryCode3':country,'indicatorCode':series,'referenceYear':int(rows[0]['date']),'value':rows[0]['value'],'status':'exact_match'})
    return receipts

def build(directory=ROOT,asof=None):
    asof=asof or datetime.now(timezone.utc)
    cm,cr,cp=read_blob(directory/'country-catalog-raw.json',CATALOG_URL,2*1024*1024)
    dm,dr,dp=read_blob(directory/'wdi-all-latest-raw.json',BULK_URL,2*1024*1024)
    revision=dm.get('lastupdated')
    if not isinstance(revision,str) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}',revision) or datetime.fromisoformat(revision).date()>asof.date():raise SourceError('invalid WDI source revision')
    data,raw_index,aggregates,excluded,blank_codes=extract(cr,dr,asof.year)
    pairs=crosscheck(raw_index,revision,directory)
    definitions={};coverage={}
    for series,(label,unit,provider,scope) in DEFINITIONS.items():
        url='https://data.worldbank.org/indicator/'+series
        definitions[series]={'label':label,'unit':unit,'provider':provider,'scope':scope,'sourceUrl':url,'metadataUrl':'https://databank.worldbank.org/metadataglossary/world-development-indicators/series/'+series,'license':LICENSE,'licenseUrl':LICENSE_URL,'termsUrl':WB_TERMS,'providerTermsUrl':FAO_TERMS if provider.startswith('Food and Agriculture') else None,'attribution':f'The World Bank: World Development Indicators: {provider}. {url}. Accessed {asof.date().isoformat()}. Licence CC BY 4.0.'+(f' FAO. {revision[:4]} (WDI source revision year). World Development Indicators: {label}. Accessed on {asof.strftime("%d %B %Y")}. {url}. Licence: CC-BY-4.0.' if provider.startswith('Food and Agriculture') else '')}
        records=[a['observations'][series] for a in data.values()];years=[r['referenceYear'] for r in records if r['status']=='reported']
        coverage[series]={'reported':len(years),'missingExplicit':sum(r['status']=='not_reported' for r in records),'absentFromResponse':sum(r['status']=='not_in_source' for r in records),'minReferenceYear':min(years) if years else None,'maxReferenceYear':max(years) if years else None}
    return {'schemaVersion':1,'source':'The World Bank — World Development Indicators (source ID 2)','license':LICENSE,'licenseUrl':LICENSE_URL,'termsUrl':WB_TERMS,'retrievedAt':asof.isoformat(),'wdiLastUpdated':revision,'catalogRows':len(cr),'excludedAggregates':aggregates,'areaCount':len(data),'sourceRows':len(dr),'excludedNonAreaRows':excluded,'aggregateRowsWithBlankCode3':blank_codes,'queryMode':'mrnev=1 latest nonempty observation per economy and indicator; no imputation','catalogReceipts':[cp],'indicatorReceipts':[dp],'independentPairVerification':pairs,'definitions':definitions,'coverage':coverage,'limitations':'Historical economy-level annual figures, not country product flows, provincial quantities, customer counts or demand. Missing is not zero. WB economy codes do not confer sovereignty or geometry. No endorsement.','areas':data}

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--output',required=True,type=Path);p.add_argument('--retrieved-at',required=True,help='Actual bounded source retrieval UTC date/time from the acquisition receipt');a=p.parse_args();asof=datetime.fromisoformat(a.retrieved_at);assert asof.tzinfo is not None
    result=build(ROOT,asof)
    with a.output.open('x',encoding='utf-8') as f:json.dump(result,f,ensure_ascii=False,allow_nan=False,indent=2);f.write('\n')
