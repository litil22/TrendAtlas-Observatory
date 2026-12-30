"""Generate country-sized lazy SVG assets from public-domain Natural Earth admin-1.
Source zip verified; no network calls. ISO reference used only to flag source code mismatches."""
from pathlib import Path
from io import BytesIO
from zipfile import ZipFile
from collections import Counter,defaultdict
from math import cos,radians,hypot
import hashlib,json
import shapefile
root=Path(__file__).resolve().parents[1]
raw=(root/'data/map-sources/ne_10m_admin_1_states_provinces.zip').read_bytes()
sha=hashlib.sha256(raw).hexdigest()
assert sha=='efc59726337323058f9446210adc96673179cd344e053666ee3d28cb58ba2b05'
z=ZipFile(BytesIO(raw));base='ne_10m_admin_1_states_provinces'
assert z.read(base+'.VERSION.txt').strip()==b'5.1.1'
r=shapefile.Reader(shp=BytesIO(z.read(base+'.shp')),shx=BytesIO(z.read(base+'.shx')),dbf=BytesIO(z.read(base+'.dbf')),encoding='utf-8')
ref=json.loads((root/'data/map-sources/iso_3166-2.json').read_text())['3166-2']
iso={x['code'] for x in ref}
# Expose a bounded initial pilot. Nepal is explicitly legacy: its source rows
# are zones, not current provinces, and must never be treated as current.
countries=['IN','AF','BD','NP','US','CA','BR','JP','DE','NG','SS','SA','MY','KR','VN','TR','EG','AR','CL','CH','DK','SE','PT','RO','AT','SG','BT','JO','KW','MN','ZM','ZW','SN','RW','CM','AO','TH','ID','ES','ET','TZ']
notes={
 'IN':'36 source administrative regions; four source codes differ from the included ISO reference. Names and source boundaries only.',
 'AF':'34 source records but 32 distinct source codes; AF-PAR and AF-URU repeat, AF-DAY and AF-PAN are absent from this map source. Do not use for current administrative joins.',
 'BD':'7 source administrative divisions, not the full current division or district list. No district-level mapping.',
 'NP':'Legacy-only source: 14 former zones, not Nepal’s current 7 provinces. Current province names are available separately in the name-only ISO reference.',
 'US':'51 source administrative boundaries (50 states and DC), not all overseas territories.',
 'CA':'13 source provinces/territories, reference only.',
 'BR':'27 source administrative regions, reference only.',
 'JP':'47 source administrative regions, reference only.',
 'DE':'16 source administrative regions, reference only.',
 'NG':'37 source administrative regions, reference only.',
 'SS':'10 source administrative regions, reference only.'
}
ref_by_country=defaultdict(set)
for row in ref:ref_by_country[row['code'].split('-')[0]].add(row['code'])
inventory=defaultdict(list)
selected=defaultdict(list)
for sr in r.iterShapeRecords():
    d=sr.record.as_dict();country=d['iso_a2']
    inventory[country].append({'id':d['adm1_code'],'name':d['name_en'] or d['name'],'code':d['iso_3166_2']})
    if country not in countries:continue
    shape=sr.shape;assert shape.shapeType==shapefile.POLYGON
    starts=list(shape.parts)+[len(shape.points)]
    rings=[shape.points[a:b] for a,b in zip(starts,starts[1:])]
    assert all(len(x)>=4 for x in rings)
    selected[country].append((d,rings))
for country in countries:
    if country in notes:continue
    codes={d['iso_3166_2'] for d,_ in selected[country]}
    assert len(codes)==len(selected[country]) and codes <= ref_by_country[country],country
    absent=len(ref_by_country[country]-codes)
    notes[country]=f'{len(codes)} source administrative regions; all source codes occur in the included ISO reference. '+(f'{absent} reference codes not in this map source (may reflect different administrative levels or dates). ' if absent else '')+'Reference only; current boundaries and current administrative completeness unverified.'
def lon_start(points):
    xs=sorted({x%360 for x,y in points})
    gaps=[((xs[(i+1)%len(xs)]-x)%360,i) for i,x in enumerate(xs)]
    _,i=max(gaps)
    return xs[(i+1)%len(xs)]
def segment_distance(p,a,b):
    dx,dy=b[0]-a[0],b[1]-a[1]
    q=((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy) if a!=b else 0
    q=max(0,min(1,q));return hypot(p[0]-a[0]-q*dx,p[1]-a[1]-q*dy)
def line(points,tol=.22):
    if len(points)<=2:return points
    i=max(range(1,len(points)-1),key=lambda j:segment_distance(points[j],points[0],points[-1]))
    if segment_distance(points[i],points[0],points[-1])<=tol:return [points[0],points[-1]]
    return line(points[:i+1],tol)[:-1]+line(points[i:],tol)
def simplify(points):
    if len(points)<10:return points
    i=max(range(1,len(points)),key=lambda j:hypot(points[j][0]-points[0][0],points[j][1]-points[0][1]))
    d=line(points[:i+1])[:-1]+line(points[i:]+[points[0]])[:-1]
    return d if len(set(d))>=3 else points
def fmt(n):return f'{n:.1f}'.rstrip('0').rstrip('.') if n else '0'
def bbox(points):
    return [round(min(x for x,y in points),1),round(min(y for x,y in points),1),round(max(x for x,y in points),1),round(max(y for x,y in points),1)]
out=root/'src/public/admin1';out.mkdir(parents=True,exist_ok=True);index={}
for country in countries:
    rows=selected[country];assert rows
    allpts=[p for _,rings in rows for ring in rings for p in ring]
    assert all(-180.001<=x<=180.001 and -90.001<=y<=90.001 for x,y in allpts)
    start=lon_start(allpts)
    lats=[p[1] for p in allpts];center=(min(lats)+max(lats))/2
    factor=cos(radians(center))
    def unscaled(p):return (((p[0]%360-start)%360)*factor,-p[1])
    vals=[unscaled(p) for p in allpts]
    xmin,ymin,xmax,ymax=bbox(vals);xmin=min(x for x,y in vals);xmax=max(x for x,y in vals);ymin=min(y for x,y in vals);ymax=max(y for x,y in vals)
    assert xmax>xmin and ymax>ymin
    scale=min(920/(xmax-xmin),520/(ymax-ymin));ox=(960-(xmax-xmin)*scale)/2;oy=(560-(ymax-ymin)*scale)/2
    def project(p):
        x,y=unscaled(p);return round(ox+(x-xmin)*scale,1),round(oy+(y-ymin)*scale,1)
    ids=set();features=[];counts=Counter(d['iso_3166_2'] for d,_ in rows)
    for d,rings in rows:
        sid=d['adm1_code'];assert sid not in ids;ids.add(sid)
        source_code=d['iso_3166_2']
        paths=[];points=[]
        for ring in rings:
            pp=[]
            for xy in map(project,ring):
                if not pp or xy!=pp[-1]:pp.append(xy)
            if pp and pp[0]==pp[-1]:pp.pop()
            if len(set(pp))<3:continue
            pp=simplify(pp)
            area=sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(pp,pp[1:]+pp[:1]))
            if abs(area)<1e-7:continue
            paths.append('M'+' '.join(','.join(map(fmt,p)) for p in pp)+'Z');points.extend(pp)
        path=''.join(paths)
        fallback=None
        if not paths:
            # Use original source label point only if inside projected country bounds.
            x,y=project((d['longitude'],d['latitude']))
            if 0<=x<=960 and 0<=y<=560:fallback=[x,y];points.append((x,y))
        if not points:
            region_bounds=None
        else:region_bounds=bbox(points)
        feature={'id':sid,'name':d['name_en'] or d['name'],'sourceCode':source_code,'codeInReference':source_code in iso,'duplicateSourceCode':counts[source_code]>1,'path':path,'point':fallback,'bbox':region_bounds}
        features.append(feature)
    features.sort(key=lambda d:(d['name'].casefold(),d['id']))
    assert len(features)==len(rows)
    data={'country':country,'source':'Natural Earth admin-1, v5.1.1 (2022 source snapshot)','sourceSha256':sha,'sourceUrl':'https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-1-states-provinces/','viewBox':[0,0,960,560],'legacy':country=='NP','note':notes[country],'regions':features}
    rawjson=json.dumps(data,ensure_ascii=False,separators=(',',':')).encode()
    assert len(rawjson)<350000,(country,len(rawjson))
    (out/(country+'.json')).write_bytes(rawjson)
    index[country]={'regions':len(features),'polygonCount':sum(bool(f['path']) for f in features),'pointOnly':sum(not f['path'] and bool(f['point']) for f in features),'selectorOnly':sum(not f['path'] and not f['point'] for f in features),'distinctSourceCodes':len(counts),'sourceCodesNotInReference':sum(not f['codeInReference'] for f in features),'repeatedSourceCodes':sorted(c for c,n in counts.items() if n>1),'length':len(rawjson),'sha256':hashlib.sha256(rawjson).hexdigest(),'legacy':data['legacy'],'note':notes[country]}
(root/'src/public/admin1-index.js').write_text('// Generated by tools/build_admin1.py. Natural Earth public-domain geometry.\nexport const admin1Index='+json.dumps(index,ensure_ascii=False,separators=(',',':'))+';\n')
(root/'data/admin1-coverage.json').write_text(json.dumps(index,indent=2)+'\n')
source_inventory={}
areas={row['alpha_2']:row['name'] for row in json.loads((root/'data/map-sources/iso_3166-1.json').read_text())['3166-1']}
assert len(areas)==249
for area in sorted(set(inventory)|set(ref_by_country)|set(areas)):
    rows=inventory.get(area,[])
    counts=Counter(x['code'] for x in rows)
    codes=set(counts)
    reference=ref_by_country[area]
    source_inventory[area]={'isoArea':area in areas,'areaName':areas.get(area),'records':len(rows),'distinctCodes':len(codes),'referenceCodes':len(reference),'exactCodeOverlap':len(codes & reference),'unmatchedSourceCodes':sorted(codes-reference),'missingReferenceCodes':sorted(reference-codes),'duplicateSourceCodes':{code:n for code,n in counts.items() if n>1},'sourceRegions':rows,'publishedInPilot':area in countries}
(root/'data/admin1-source-inventory.json').write_text(json.dumps(source_inventory,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(index,indent=2))
