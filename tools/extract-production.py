"""Extract a bounded, research-only FAOSTAT QCL official-figure snapshot.

Run against the official public bulk ZIP after checking its manifest, license,
release date and file size. This script performs no network requests.
"""
import argparse
import csv
import hashlib
import io
import json
import math
import zipfile
from datetime import date
from pathlib import Path

SOURCE_URL = 'https://bulks-faostat.fao.org/production/Production_Crops_Livestock_E_All_Data_(Normalized).zip'
DATASET_URL = 'https://data.fao.org/catalog/iso/d24a448b-3b62-4c09-8c1d-4a39bb599876'
MANIFEST_URL = 'https://bulks-faostat.fao.org/production/datasets_E.json'
TERMS_URL = 'https://www.fao.org/contact-us/terms/db-terms-of-use/en/'
LICENSE_URL = 'https://creativecommons.org/licenses/by/4.0/'
MEMBER = 'Production_Crops_Livestock_E_All_Data_(Normalized).csv'
AREAS = {
    'IN': ('100','356','India'), 'US': ('231','840','United States of America'),
    'BR': ('21','076','Brazil'), 'AU': ('10','036','Australia'),
    'CA': ('33','124','Canada'), 'AR': ('9','032','Argentina'),
    'JP': ('110','392','Japan'), 'ID': ('101','360','Indonesia'),
    'MX': ('138','484','Mexico'), 'PH': ('171','608','Philippines'),
    'TH': ('216','764','Thailand'), 'VN': ('237','704','Viet Nam'),
    'ZA': ('202','710','South Africa'), 'KE': ('114','404','Kenya'),
    'NG': ('159','566','Nigeria'), 'ET': ('238','231','Ethiopia'),
    'SS': ('277','728','South Sudan'), 'CD': ('250','180','Democratic Republic of the Congo'),
}
ITEMS = {'maize': ('56','0112','Maize (corn)'), 'rice': ('27','0113','Rice'), 'wheat': ('15','0111','Wheat')}
FLAGS = {'A':'Official figure','E':'Estimated value','I':'Value imputed by a receiving agency','M':'Missing value; data cannot exist','X':'Figure from external organization'}
AREA_BY_CODE = {v[0]: (k,v) for k,v in AREAS.items()}
ITEM_BY_CODE = {v[0]: (k,v) for k,v in ITEMS.items()}

def extract(source: Path, revision: str, accessed: str, through: int):
    if source.stat().st_size > 42_000_000:
        raise ValueError('Source exceeds 42 MB compressed limit')
    digest = hashlib.sha256()
    with source.open('rb') as stream:
        while block := stream.read(1024 * 1024):
            digest.update(block)
    release_date, access_date = date.fromisoformat(revision), date.fromisoformat(accessed)
    if access_date < release_date or not 1965 <= through < release_date.year + 1:
        raise ValueError('Incompatible release, access or reference year')
    years = list(range(through - 4, through + 1))
    year_strings = set(map(str, years))
    records = {}
    with zipfile.ZipFile(source) as archive:
        info = archive.getinfo(MEMBER)
        if info.file_size > 600_000_000:
            raise ValueError('Source exceeds 600 MB uncompressed limit')
        with archive.open(info) as raw:
            # CSV is streamed, never extracted to arbitrary paths.
            reader = csv.DictReader(io.TextIOWrapper(raw, encoding='utf-8-sig'))
            expected = {'Area Code','Area Code (M49)','Area','Item Code','Item Code (CPC)','Item','Element Code','Element','Year Code','Year','Unit','Value','Flag','Note'}
            if set(reader.fieldnames or []) != expected:
                raise ValueError('Unexpected source columns')
            for row in reader:
                area = AREA_BY_CODE.get(row['Area Code'])
                item = ITEM_BY_CODE.get(row['Item Code'])
                if not area or not item or row['Element Code'] != '5510' or row['Year'] not in year_strings:
                    continue
                country, a = area
                product, p = item
                if (row['Area Code (M49)'].lstrip("'") != a[1] or row['Area'] != a[2] or
                    row['Item Code (CPC)'].lstrip("'") != p[1] or row['Item'] != p[2] or
                    row['Element'] != 'Production' or row['Year Code'] != row['Year'] or row['Unit'] != 't'):
                    raise ValueError(f'Inconsistent source identity for {country}/{product}/{row["Year"]}')
                year = int(row['Year'])
                key = (country,product,year)
                if key in records:
                    raise ValueError(f'Duplicate source row: {key}')
                flag = row['Flag']
                if flag not in FLAGS:
                    raise ValueError(f'Unknown source flag {flag!r}')
                value = None
                status = 'withheld_non_official'
                if flag == 'A':
                    value = float(row['Value'])
                    if not math.isfinite(value) or value < 0:
                        raise ValueError(f'Invalid official figure: {key}')
                    if row['Note']:
                        raise ValueError(f'Official row has a source note requiring review: {key}')
                    status = 'reported'
                elif flag == 'M':
                    status = 'source_missing'
                records[key] = {'year':year,'value':value,'flag':flag,'status':status}
    result = {
        'schemaVersion':1,'domain':'QCL','elementCode':'5510','element':'Production','unit':'t',
        'revisionDate':revision,'sourceAccessDate':accessed,'sourceArchiveSha256':digest.hexdigest(),
        'sourceUrl':SOURCE_URL,'datasetUrl':DATASET_URL,'manifestUrl':MANIFEST_URL,'termsUrl':TERMS_URL,'license':'CC BY 4.0','licenseUrl':LICENSE_URL,
        'years':years,'flags':FLAGS,
        'countries':{k:{'areaCode':a[0],'m49Code':a[1],'name':a[2]} for k,a in AREAS.items()},
        'products':{k:{'itemCode':p[0],'cpcCode':p[1],'name':p[2]} for k,p in ITEMS.items()},
        'series':{country:{product:[records.get((country,product,year),{'year':year,'value':None,'flag':None,'status':'not_in_source'}) for year in years] for product in ITEMS} for country in AREAS},
    }
    return result

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source',type=Path,required=True)
    parser.add_argument('--revision',required=True)
    parser.add_argument('--accessed',required=True)
    parser.add_argument('--through',type=int,required=True)
    parser.add_argument('--output',type=Path,default=Path('data/production-qcl.json'))
    args=parser.parse_args()
    result=extract(args.source,args.revision,args.accessed,args.through)
    args.output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(f'Wrote {args.output}: {len(result["countries"])} countries × {len(result["products"])} crops × {len(result["years"])} years')
