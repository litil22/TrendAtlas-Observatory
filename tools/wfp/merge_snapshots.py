#!/usr/bin/env python3
"""Merge independently retrieved local WFP snapshot files without hiding vintage differences."""
import argparse
import json
from datetime import datetime, timezone
from pathlib import Path
from extract import COUNTRIES, LICENSE, LICENSE_URL, SourceError


def merge(snapshots, assembled):
    combined={}
    template=None
    for source in snapshots:
        if source.get('schemaVersion')!=1 or source.get('license')!=LICENSE or source.get('licenseUrl')!=LICENSE_URL or source.get('source')!='WFP - World Food Programme via UN OCHA Humanitarian Data Exchange (HDX)':
            raise SourceError('unexpected snapshot metadata or license')
        if template is None:
            template={k:v for k,v in source.items() if k not in ('countries','retrievedAt','assembledAt','retrievalSemantics')}
        for code,row in source.get('countries',{}).items():
            if code in combined or code not in COUNTRIES:
                raise SourceError('duplicate or unsupported snapshot country')
            name,iso3,slug,resource=COUNTRIES[code]
            if row.get('country')!=name or row.get('iso3')!=iso3 or row.get('resourceId')!=resource or row.get('datasetUrl')!=f'https://data.humdata.org/dataset/{slug}':
                raise SourceError('snapshot country/resource identity mismatch')
            timestamp=row.get('retrievedAt',source.get('retrievedAt'))
            if not isinstance(timestamp,str) or datetime.fromisoformat(timestamp).tzinfo is None:
                raise SourceError('missing source retrieval time')
            combined[code]={**row,'retrievedAt':timestamp}
    if not combined:
        raise SourceError('no snapshot countries')
    return {**template,'retrievedAt':min((v['retrievedAt'] for v in combined.values()),key=datetime.fromisoformat),
            'assembledAt':assembled.isoformat(),'retrievalSemantics':'Top-level retrievedAt is earliest included source retrieval time; use each country retrievedAt for source access. Observation dates are independent.',
            'countries':combined}


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('inputs',nargs='+',type=Path)
    p.add_argument('--output',required=True,type=Path)
    args=p.parse_args()
    snapshots=[json.loads(path.read_text()) for path in args.inputs]
    snapshot=merge(snapshots,datetime.now(timezone.utc))
    with args.output.open('x',encoding='utf-8') as handle:
        json.dump(snapshot,handle,ensure_ascii=False,indent=2,allow_nan=False);handle.write('\n')

if __name__=='__main__':main()
