"""Build a small SVG-path asset from pinned Natural Earth map units and tiny points.
Only geometry and ISO identifiers are retained; no external calls are made.
"""
import json
import hashlib
from pathlib import Path
from collections import defaultdict
from math import hypot

ROOT=Path(__file__).resolve().parents[1]
SRC=ROOT/'data/map-sources'
SOURCE_SHA={
    'map-units.geojson':'b8d421aca6e9e08e8cdf09cc26af111cc3e0deba4fe915611d58ade71e8a4db0',
    'tiny-countries.geojson':'e44d2a67feed7fd0c74b4b2c0342ade1983c038e43e32acc461c82bfa6538009',
}
def read_source(name):
    raw=(SRC/name).read_bytes()
    assert hashlib.sha256(raw).hexdigest()==SOURCE_SHA[name],name
    return json.loads(raw)['features']

# ISO allows free use of alpha-2 codes; this sorted list contains code identifiers
# only, no copied country name strings. See source/ISO-CODES-NOTICE.txt.
codes=(ROOT/'data/iso-alpha2.txt').read_text().split()
assert len(codes)==249 and codes==sorted(set(codes))
allowed=set(codes)
def project(coord):
    lon,lat=coord[:2]
    if not(-180.001<=lon<=180.001 and -90.001<=lat<=90.001):
        raise ValueError('invalid source coordinate')
    return (round((lon+180)/360*1000,1),round((90-lat)/180*500,1))
def fmt(n):
    return f'{n:.1f}'.rstrip('0').rstrip('.') if n else '0'
def segment_distance(p,a,b):
    dx,dy=b[0]-a[0],b[1]-a[1]
    q=((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy) if a!=b else 0
    q=max(0,min(1,q))
    return hypot(p[0]-a[0]-q*dx,p[1]-a[1]-q*dy)
def simplify_line(points,tolerance=0.25):
    if len(points)<=2:return points
    i=max(range(1,len(points)-1),key=lambda j:segment_distance(points[j],points[0],points[-1]))
    if segment_distance(points[i],points[0],points[-1])<=tolerance:return [points[0],points[-1]]
    return simplify_line(points[:i+1],tolerance)[:-1]+simplify_line(points[i:],tolerance)
def simplify_ring(points):
    # Split each closed ring at its farthest vertex to avoid degenerate
    # same-start/end simplification; preserve small rings at display scale.
    if len(points)<10:return points
    i=max(range(1,len(points)),key=lambda j:hypot(points[j][0]-points[0][0],points[j][1]-points[0][1]))
    simplified=simplify_line(points[:i+1])[:-1]+simplify_line(points[i:]+[points[0]])[:-1]
    return simplified if len(set(simplified))>=3 else points
def path_ring(coords):
    points=[]
    for xy in map(project,coords):
        if not points or xy!=points[-1]:points.append(xy)
    if len(points)>1 and points[0]==points[-1]:points.pop()
    if len(set(points))<3:return ''
    points=simplify_ring(points)
    # A quantized source polygon can collapse into a line; omit only if area is zero.
    area=sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(points,points[1:]+points[:1]))
    if abs(area)<1e-8:return ''
    return 'M'+' '.join(','.join(map(fmt,p)) for p in points)+'Z'
def feature_path(g):
    polygons=[g['coordinates']] if g['type']=='Polygon' else g['coordinates']
    assert g['type'] in ['Polygon','MultiPolygon']
    paths=[]
    for polygon in polygons:
        exterior=path_ring(polygon[0])
        if exterior: paths.append(exterior+''.join(path_ring(ring) for ring in polygon[1:]))
    return ''.join(paths)

units=read_source('map-units.geojson')
tiny=read_source('tiny-countries.geojson')
by_code=defaultdict(lambda:{'paths':[],'points':[]})
other=[]
for f in units:
    p=f['properties'];code=p['ISO_A2_EH'];d=feature_path(f['geometry'])
    if code not in allowed:
        if d:other.append({'name':p['NAME_EN'] or p['NAME'],'path':d})
        continue
    if d:by_code[code]['paths'].append(d)
    # A feature can be too tiny to survive rounding. Label coordinates come
    # from the same source feature, never inferred from a measured observation.
    else:by_code[code]['points'].append(project([p['LABEL_X'],p['LABEL_Y']]))
for f in tiny:
    p=f['properties'];code=p['ISO_A2_EH']
    if code in allowed:
        xy=project(f['geometry']['coordinates'])
        if xy not in by_code[code]['points']:by_code[code]['points'].append(xy)
result={c:{'paths':by_code[c]['paths'],'points':by_code[c]['points']} for c in codes}
assert set(result)==allowed
poly=[c for c,p in result.items() if p['paths']]
point_only=[c for c,p in result.items() if not p['paths'] and p['points']]
list_only=[c for c,p in result.items() if not p['paths'] and not p['points']]
assert set(poly+point_only+list_only)==allowed
meta={'release':'Natural Earth v5.1.2','sourceCommit':'f1890d9f152c896d250a77557a5751a93d494776','codeCount':len(codes),'polygonCount':len(poly),'pointOnlyCodes':point_only,'selectorOnlyCodes':list_only,'mappedCount':len(poly)+len(point_only),'otherMapUnits':len(other),'unitFeatureCount':len(units),'tinyFeatureCount':len(tiny),'sourceSHA256':SOURCE_SHA,'transform':'Equirectangular 1000x500, coordinates rounded to 0.1 SVG unit, closed-ring Douglas–Peucker tolerance 0.25 SVG unit. Consecutive duplicates and zero-area quantized rings omitted. Generalized reference map, not accurate boundary survey.'}
out=ROOT/'src/public/world-map-data.js'
out.write_text('// Generated by tools/build_world_map.py; see source provenance.\nexport const worldMapData = '+json.dumps(result,ensure_ascii=False,separators=(',',':'))+';\nexport const otherMapUnits = '+json.dumps(other,ensure_ascii=False,separators=(',',':'))+';\nexport const mapMetadata = '+json.dumps(meta,ensure_ascii=False,separators=(',',':'))+';\n')
(ROOT/'data/map-metadata.json').write_text(json.dumps(meta,indent=2)+'\n')
print(json.dumps(meta,indent=2));print('asset bytes',out.stat().st_size)
