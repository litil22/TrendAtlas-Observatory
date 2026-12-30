#!/usr/bin/env python3
"""Bounded, deterministic WFP/HDX retail-price snapshot for selected pilot countries."""
import argparse
import csv
import hashlib
import io
import json
import re
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation
from urllib.parse import urlparse
from urllib.request import Request, HTTPRedirectHandler, build_opener

CSV_CAP = 8 * 1024 * 1024
META_CAP = 256 * 1024
MAX_ROWS = 100_000
LICENSE = 'CC BY 3.0 IGO'
LICENSE_URL = 'https://creativecommons.org/licenses/by/3.0/igo/'
COUNTRIES = {
    'BD': ('Bangladesh','BGD','wfp-food-prices-for-bangladesh','966ab7ac-56d6-4dac-8eba-dfe815d59a52'),
    'NP': ('Nepal','NPL','wfp-food-prices-for-nepal','10bae3d7-82bf-4caf-a216-5fb4a8ff6e43'),
    'AF': ('Afghanistan','AFG','wfp-food-prices-for-afghanistan','03e6ce5d-03a2-4e60-8d04-afa39c5972f4'),
}
FIELDS = ('date','admin1','admin2','market','market_id','latitude','longitude','category','commodity','commodity_id','unit','priceflag','pricetype','currency','price','usdprice')

class SourceError(ValueError):
    pass


def bounded_read(response, cap):
    data = response.read(cap + 1)
    if len(data) > cap:
        raise SourceError('response exceeds byte cap')
    return data


def checked_url(url, resource_id=None):
    parsed = urlparse(url)
    safe_origin = parsed.scheme == 'https' and not parsed.username and not parsed.password and parsed.port in (None,443)
    official = parsed.hostname == 'data.humdata.org'
    cdn = (resource_id is not None and parsed.hostname == 's3.us-east-1.amazonaws.com'
           and parsed.path.startswith(f'/hdx-production-filestore/resources/{resource_id}/')
           and parsed.path.count('/') == 4 and parsed.path.endswith('.csv'))
    if not safe_origin or not (official or cdn):
        raise SourceError('unexpected HDX URL')
    return url


class CheckedRedirect(HTTPRedirectHandler):
    def __init__(self, resource_id):
        self.resource_id=resource_id

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        checked_url(newurl,self.resource_id)
        return super().redirect_request(req,fp,code,msg,headers,newurl)


def fetch(url, cap, resource_id=None):
    request = Request(checked_url(url), headers={'User-Agent':'TrendAtlas WFP snapshot/1.0'})
    # HDX redirects resource downloads to its own S3 filestore. Validate the
    # resource ID and host before following, and never log signed URL queries.
    opener=build_opener(CheckedRedirect(resource_id))
    with opener.open(request, timeout=45) as response:
        checked_url(response.geturl(),resource_id)
        if response.status != 200:
            raise SourceError(f'unexpected HTTP status {response.status}')
        return bounded_read(response, cap)


def verify_metadata(meta, slug, resource_id):
    if not meta.get('success'):
        raise SourceError('HDX metadata query failed')
    result = meta.get('result', {})
    if result.get('name') != slug or result.get('license_title') != 'Creative Commons Attribution for Intergovernmental Organisations (CC BY-IGO)':
        raise SourceError('unexpected dataset or license')
    if result.get('license_url','').replace('https://','http://').rstrip('/') not in ('http://creativecommons.org/licenses/by/3.0/igo','http://creativecommons.org/licenses/by/3.0/igo/legalcode'):
        raise SourceError('unexpected license URL')
    matches = [r for r in result.get('resources', []) if r.get('id') == resource_id and r.get('format','').upper() == 'CSV']
    if len(matches)!=1:
        raise SourceError('expected resource unavailable')
    resource=matches[0]
    size=resource.get('size')
    if not isinstance(size,int) or not 0<size<=CSV_CAP:
        raise SourceError('declared resource exceeds cap or size missing')
    checked_url(resource['url'])
    if f'/resource/{resource_id}/download/' not in resource['url']:
        raise SourceError('resource URL mismatch')
    return resource


def decimal_string(value, *, allow_blank=False):
    if allow_blank and not value:
        return None
    try:
        number=Decimal(value)
    except (ValueError, InvalidOperation, TypeError) as exc:
        raise SourceError('invalid numeric value') from exc
    if not number.is_finite() or number<=0:
        raise SourceError('invalid numeric value')
    return value


def family(name):
    for base in ('Rice','Wheat','Maize','Bread'):
        if name == base or name.startswith(base+' ') or name.startswith(base+' ('):
            return base.lower()
    return None


def extract(data, as_of):
    reader=csv.DictReader(io.StringIO(data.decode('utf-8-sig')))
    if reader.fieldnames != list(FIELDS):
        raise SourceError('unexpected CSV header')
    selected=[]
    skipped=0
    latest=None
    total_rows=0
    for row in reader:
        total_rows+=1
        if total_rows>MAX_ROWS:
            raise SourceError('row count exceeds cap')
        if None in row or any(v is None for v in row.values()):
            raise SourceError('malformed CSV row')
        product=family(row['commodity'])
        if not product or row['priceflag']!='actual' or row['pricetype']!='Retail':
            continue
        try:
            observed=date.fromisoformat(row['date'])
            if observed>as_of or not all(row[field].strip() for field in ('market','market_id','commodity_id','unit','currency')) or not re.fullmatch(r'[A-Z]{3}',row['currency']):
                raise SourceError('missing identity or invalid date/currency')
            decimal_string(row['price'])
            # WFP supplies USD conversions but these are not necessary to the native price.
            usd=decimal_string(row['usdprice'],allow_blank=True)
        except (ValueError,TypeError):
            skipped+=1
            continue
        item={k:row[k] for k in FIELDS}
        item['usdprice']=usd
        item['productFamily']=product
        latest=max(latest,observed) if latest else observed
        selected.append((observed,item))
    if latest is None:
        raise SourceError('no valid retail staple observations')
    floor=latest-timedelta(days=89)
    result={}
    identical_duplicates=0
    for observed,item in selected:
        if observed<floor:
            continue
        identity=tuple(item[x] for x in ('date','market_id','commodity_id','unit','currency','priceflag','pricetype'))
        if identity in result:
            if result[identity] != item:
                raise SourceError(f'conflicting duplicate identity: {identity}')
            identical_duplicates+=1
            continue
        result[identity]=item
    return {'latestObservation':latest.isoformat(),'windowStart':floor.isoformat(),'windowEnd':latest.isoformat(),
            'sourceRows':total_rows,'invalidSelectedRows':skipped,'identicalDuplicates':identical_duplicates,
            'rows':[result[key] for key in sorted(result)]}


def build(retrieved, codes=None):
    countries={}
    for code in codes or COUNTRIES:
        country,iso3,slug,resource_id=COUNTRIES[code]
        metadata_url=f'https://data.humdata.org/api/3/action/package_show?id={slug}'
        meta=json.loads(fetch(metadata_url,META_CAP))
        resource=verify_metadata(meta,slug,resource_id)
        data=fetch(resource['url'],CSV_CAP,resource_id)
        if len(data)!=resource['size']:
            raise SourceError('download size differs from metadata; retry with new metadata')
        current=extract(data,retrieved.date())
        current.update(country=country,iso3=iso3,datasetUrl=f'https://data.humdata.org/dataset/{slug}',resourceId=resource_id,
                       resourceUrl=resource['url'],retrievedAt=retrieved.isoformat(),metadataModified=resource.get('last_modified'),bytes=len(data),sha256=hashlib.sha256(data).hexdigest())
        countries[code]=current
    return {'schemaVersion':1,'source':'WFP - World Food Programme via UN OCHA Humanitarian Data Exchange (HDX)',
            'sourceGuide':'https://hdx-hapi.readthedocs.io/en/latest/data_usage_guides/food_security_nutrition_and_poverty/#food-prices-market-monitor',
            'license':LICENSE,'licenseUrl':LICENSE_URL,'attribution':'Source: WFP World Food Programme, Food Prices data, via HDX. Filtered to actual retail staple observations in the latest 90-day window; native values and units unchanged. No endorsement implied.',
            'retrievedAt':retrieved.isoformat(),'observationFrequency':'monthly','refreshRecommendation':'weekly, bounded cache; retain dated snapshots on failure',
            'limitations':'Market price observations, not customer demand, actual stock, food insecurity status, or shortage. No mixed units, currencies, commodity subtypes, sources or markets in averages. Dates are observation periods, not live quotes.',
            'countries':countries}


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output',required=True,help='New JSON file path')
    parser.add_argument('--country',choices=COUNTRIES,action='append',help='Restrict to selected country code; repeat to select multiple; default all three')
    args=parser.parse_args()
    result=build(datetime.now(timezone.utc),args.country)
    with open(args.output,'x',encoding='utf-8') as out:
        json.dump(result,out,ensure_ascii=False,indent=2,allow_nan=False)
        out.write('\n')

if __name__=='__main__':
    main()
