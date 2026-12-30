#!/usr/bin/env python3
"""Strict offline extraction for FAOSTAT FBS December 2026 vintage."""
import csv, hashlib, io, json, zipfile, decimal, itertools, pathlib, collections
SOURCE_SHA='6ffba564f0959fceb6218bb5b173cb010a6f84c8313a25270510fb64b480b16b'
AREAS={'AF':('2','004','Afghanistan'),'AR':('9','032','Argentina'),'AU':('10','036','Australia'),'BD':('16','050','Bangladesh'),'BR':('21','076','Brazil'),'CA':('33','124','Canada'),'CD':('250','180','Democratic Republic of the Congo'),'CN':('41','156','China, mainland'),'EG':('59','818','Egypt'),'ET':('238','231','Ethiopia'),'FR':('68','250','France'),'DE':('79','276','Germany'),'IN':('100','356','India'),'ID':('101','360','Indonesia'),'JP':('110','392','Japan'),'KE':('114','404','Kenya'),'NP':('149','524','Nepal'),'NG':('159','566','Nigeria'),'PK':('165','586','Pakistan'),'RU':('185','643','Russian Federation'),'TH':('216','764','Thailand'),'TR':('223','792','Türkiye'),'UA':('230','804','Ukraine'),'GB':('229','826','United Kingdom of Great Britain and Northern Ireland'),'US':('231','840','United States of America'),'VN':('237','704','Viet Nam')}
ITEMS={'2511':'Wheat and products','2514':'Maize and products','2807':'Rice and products','2513':'Barley and products','2542':'Sugar (Raw Equivalent)'}
ELEMENTS={'5511':'Production','5611':'Import quantity','5911':'Export quantity','5301':'Domestic supply quantity','5142':'Food'}
FLAGS={'A':'Official value','E':'Estimated value','I':'Value imputed by a receiving agency','L':'Missing value; data exist but were not collected','X':'Value from external organization'}
HEADER=['Area Code','Area Code (M49)','Area','Item Code','Item Code (FBS)','Item','Element Code','Element','Year Code','Year','Unit','Value','Flag','Note']
YEARS=(2022,2023,2024)
AREA_REV={v[0]:k for k,v in AREAS.items()}
def row_key(row):
 if len(row)!=14: raise ValueError('unexpected row width')
 a,m,name,i,ic,item,e,element,yc,year,u,value,flag,note=row
 if a not in AREA_REV or i not in ITEMS or e not in ELEMENTS or year not in map(str,YEARS): return None
 iso=AREA_REV[a]
 if (a,m.lstrip("'"),name)!=AREAS[iso] or ic!='S'+i or item!=ITEMS[i] or element!=ELEMENTS[e] or yc!=year or u!='1000 t' or flag not in FLAGS:raise ValueError(('identity/unit/flag mismatch',row,AREAS[iso]))
 if flag!='L':
  v=decimal.Decimal(value)
  if not v.is_finite():raise ValueError(('invalid quantity',row))
 elif value: raise ValueError('missing value contains quantity')
 return iso,i,e,int(year)
def make_cells(rows):
 selected={}
 for r in rows:
  k=row_key(r)
  if k is not None:
   if k in selected:raise ValueError('duplicate source observation')
   selected[k]=r
   if len(selected)>len(AREAS)*len(ITEMS)*len(ELEMENTS)*len(YEARS):raise ValueError('selection cap')
 cells=[]
 for iso,i,e,y in itertools.product(sorted(AREAS),sorted(ITEMS),sorted(ELEMENTS),YEARS):
  r=selected.get((iso,i,e,y));flag=r[12] if r else None
  status={'A':'official','E':'estimated','I':'withheld_imputed','L':'missing_source','X':'withheld_external'}.get(flag,'not_in_source')
  val=None
  if flag in ('A','E'):
   v=decimal.Decimal(r[11])
   if v<0: status='withheld_negative_source_quantity'
   else: val=int(v) if v==v.to_integral_value() else float(v)
  cells.append({'iso2':iso,'faoAreaCode':AREAS[iso][0],'areaM49':AREAS[iso][1],'sourceAreaName':AREAS[iso][2],'fbsCode':'S'+i,'item':ITEMS[i],'elementCode':e,'element':ELEMENTS[e],'year':y,'unit':'1000 t','sourceFlag':flag,'flagMeaning':FLAGS.get(flag),'status':status,'value':val,'sourceNote':r[13] if r and r[13] else None})
 return selected,cells
def extract(p):
 if p.stat().st_size>64_000_000:raise ValueError('compressed cap')
 with p.open('rb') as f:
  digest=hashlib.file_digest(f,'sha256').hexdigest()
 if digest!=SOURCE_SHA:raise ValueError('source checksum mismatch (this extractor is edition-specific)')
 with zipfile.ZipFile(p) as z:
  names=z.infolist();assert len(names)==5
  for i in names:
   if i.file_size>750_000_000 or i.file_size/max(1,i.compress_size)>50:raise ValueError('uncompressed/ratio cap')
  for suffix in ('AreaCodes','Elements','Flags','ItemCodes'):
   n=f'FoodBalanceSheets_E_{suffix}.csv'; raw=z.read(n);pathlib.Path(n).write_bytes(raw)
  with io.TextIOWrapper(z.open('FoodBalanceSheets_E_All_Data_(Normalized).csv'),encoding='utf-8-sig',newline='') as f:
   reader=csv.reader(f);assert next(reader)==HEADER
   stats={'sourceRows':0,'maxYear':0}
   def streamed():
    for r in reader:
     stats['sourceRows']+=1
     if stats['sourceRows']>5_337_205:raise ValueError('source row cap')
     stats['maxYear']=max(stats['maxYear'],int(r[9]))
     if r[0] in AREA_REV and r[3] in ITEMS and r[6] in ELEMENTS and r[9] in ('2022','2023','2024'):yield r
   selected,cells=make_cells(streamed())
  assert stats=={'sourceRows':5337205,'maxYear':2024},stats
 return selected,cells,stats

def main():
 selected,cells,stats=extract(pathlib.Path('source.zip'))
 meta=json.loads(pathlib.Path('response.json').read_text()); stats.update({'sourceSelectedRows':len(selected),'selectedAreas':len(AREAS),'publicStatuses':dict(collections.Counter(c['status'] for c in cells)),'latestYearStatuses':dict(collections.Counter(c['status'] for c in cells if c['year']==2024))})
 result={'schemaVersion':1,'source':{'name':'FAOSTAT Food Balances (2010-)','domain':'FBS','publisher':'Food and Agriculture Organization of the United Nations','license':'CC BY 4.0 subject to FAO Statistical Database Terms','licenseUrl':'https://creativecommons.org/licenses/by/4.0/','termsUrl':'https://www.fao.org/contact-us/terms/db-terms-of-use/','catalogUrl':'https://data.fao.org/catalog/iso/2f264bb6-1238-459a-bf8b-0e2d0a16804a','methodologyUrl':'https://files-faostat.fao.org/production/FBS/New%20FBS%20methodology.pdf','attribution':'FAO. 2026. FAOSTAT: Food Balances (2010-). Accessed on 30 December 2026. https://www.fao.org/faostat/en/#data/FBS. Licence: CC-BY-4.0.','scope':'National annual food balances, commodity groups expressed as primary-product equivalents. Not current customs shipments, consumer purchases, unmet demand, inventory or province data. Food means availability for human consumption, not actual intake.','sourcePolicy':'Only A and E values exposed. I and X withheld with original flag. Negative source quantities are withheld explicitly. Missing rows are not zero. No inference or fallback.','notes':['China maps to source China, mainland M49 156, excludes SARs and Taiwan; not China aggregate.','South Sudan is absent from the source area catalog; unsupported.','No endorsement by FAO.'],**meta},'coverage':stats,'cells':cells}
 pathlib.Path('snapshot.json').write_text(json.dumps(result,ensure_ascii=False,separators=(',',':'))+'\n');print(json.dumps(stats,indent=2)); print('snapshot sha',hashlib.sha256(pathlib.Path('snapshot.json').read_bytes()).hexdigest())
if __name__=='__main__':main()
