import json,re
from pathlib import Path
iso_path=Path('source/iso_3166-1.json')
iso={x['alpha_2']:x for x in json.loads(iso_path.read_text())['3166-1']}
original=set('IN US GB DE JP AU BR CA SG AE ZA MX FR ES IT NL TW HK ID MY PH TH VN NZ KE NG AR CL BE IE RO'.split())
probes={r['geo']:r for r in json.loads(Path('probe-results.json').read_text())}
rows=[]
for line in Path('selector.tsv').read_text().splitlines():
    code,label=line.split('\t')
    assert code in iso
    sample=probes.get(code)
    rows.append(dict(geo=code,iso3=iso[code]['alpha_3'],label=label,selectorListed=True,codeBasis='ISO 3166-1 alpha-2; actual feed code separately sample-verified where stated',existingConfigured=code in original,feedVerification='sample-verified' if sample and sample['status']=='rss-verified' else 'not-sampled-in-this-audit',sample=sample))
result=dict(selectorURL='https://trends.google.com/trending?geo=US&hl=en',selectorObservedUTCDate='2026-12-30',sourceDocs=['https://support.google.com/trends/answer/3076011','https://support.google.com/trends/answer/4365538','https://policies.google.com/terms','https://trends.google.com/robots.txt'],statusNote='Listed locations are configuration candidates, not verified feeds unless separately sampled. Country codes mapped from ISO; no non-listed fallback; never infer buyers, actual demand, inventory or local measurements from query buckets.',countries=rows)
Path('consumer-coverage.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
