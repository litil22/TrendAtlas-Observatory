"""Extract only freely usable ISO alpha-2 identifiers, sorted and unique."""
from pathlib import Path
import json
root=Path(__file__).resolve().parents[1]
records=json.loads((root/'data/map-sources/iso_3166-1.json').read_text())['3166-1']
codes=sorted({r['alpha_2'] for r in records})
assert len(codes)==249 and all(len(code)==2 and code.isascii() and code.isupper() for code in codes)
(root/'data/iso-alpha2.txt').write_text(' '.join(codes)+'\n')
