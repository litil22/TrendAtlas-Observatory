"""Build LGPL-licensed name-only subdivision table from vendored source JSON.
This module does not create administrative polygons or coordinates."""
from pathlib import Path
import json,hashlib,collections
root=Path(__file__).resolve().parents[1]
p=root/'data/map-sources/iso_3166-2.json';raw=p.read_bytes()
digest=hashlib.sha256(raw).hexdigest()
assert digest=='4dddd6dc5ea7cc7dba1ee289c659c94c61d45813f0e5f797363de28bf3e8e29a'
records=json.loads(raw)['3166-2']
codes=set((root/'data/iso-alpha2.txt').read_text().split())
groups=collections.defaultdict(list)
for r in records:
    code=r['code'].split('-')[0];assert code in codes
    groups[code].append([r['code'],r['name'],r['type'],r.get('parent')])
assert len({r['code'] for r in records})==len(records)
data={c:sorted(rows) for c,rows in sorted(groups.items())}
out=root/'src/public/world-map-subdivisions.js'
out.write_text('// Data: Debian iso-codes, LGPL-2.1-or-later. See data/map-sources/ISO-CODES-NOTICE.txt and data/map-sources/LGPL-2.1.txt. Name-only reference; no polygons or measured data.\nexport const subdivisionNames='+json.dumps(data,ensure_ascii=False,separators=(',',':'))+';\nexport const subdivisionMetadata='+json.dumps({'count':len(records),'countryCount':len(data),'sourceSHA256':digest,'license':'LGPL-2.1-or-later'},separators=(',',':'))+';\n')
print(len(records),len(data),out.stat().st_size,digest)
