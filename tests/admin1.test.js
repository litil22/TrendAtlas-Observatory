import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {admin1Index} from '../src/public/admin1-index.js';
import {admin1Availability,regionLabel,formatCodeStatus,zoomRegionBox} from '../src/public/admin1-explorer.js';
const data=code=>JSON.parse(readFileSync(new URL('../src/public/admin1/'+code+'.json',import.meta.url),'utf8'));
test('all 41 pilot assets have exact count, independently bounded size and checksum',()=>{
 const counts={"IN":36,"AF":34,"BD":7,"NP":14,"US":51,"CA":13,"BR":27,"JP":47,"DE":16,"NG":37,"SS":10,"SA":13,"MY":16,"KR":17,"VN":63,"TR":81,"EG":27,"AR":24,"CL":16,"CH":26,"DK":5,"SE":21,"PT":20,"RO":42,"AT":9,"SG":5,"BT":20,"JO":12,"KW":6,"MN":22,"ZM":10,"ZW":10,"SN":14,"RW":5,"CM":10,"AO":18,"TH":77,"ID":33,"ES":52,"ET":11,"TZ":30};
 assert.deepEqual(Object.keys(admin1Index).sort(),Object.keys(counts).sort());
 let total=0;
 for(const code of Object.keys(counts)){const raw=readFileSync(new URL('../src/public/admin1/'+code+'.json',import.meta.url));const d=JSON.parse(raw);const m=admin1Index[code];assert.equal(d.country,code);assert.equal(d.regions.length,counts[code]);assert.equal(new Set(d.regions.map(r=>r.id)).size,counts[code]);assert.equal(m.length,raw.length);assert.equal(m.sha256,createHash('sha256').update(raw).digest('hex'));assert.ok(raw.length<350000);total+=raw.length}
 assert.equal(total,1892112);assert.equal(admin1Availability('BV'),null);assert.equal(admin1Availability('__proto__'),null);
});
test('source caveats retain mismatches and legacy Nepal, without treating data as current ISO join',()=>{
 assert.equal(data('IN').regions.filter(r=>!r.codeInReference).length,4);assert.ok(data('IN').regions.some(r=>r.sourceCode==='IN-UP'&&r.name==='Uttar Pradesh'));
 const af=data('AF');assert.equal(af.regions.filter(r=>r.duplicateSourceCode).length,4);assert.deepEqual(admin1Index.AF.repeatedSourceCodes,['AF-PAR','AF-URU']);assert.ok(af.regions.every(r=>!['AF-DAY','AF-PAN'].includes(r.sourceCode)));
 assert.ok(regionLabel(af.regions.find(r=>r.duplicateSourceCode)).includes('source record'));assert.match(formatCodeStatus(af.regions.find(r=>r.duplicateSourceCode)),/not a unique/);
 const np=data('NP');assert.equal(np.legacy,true);assert.equal(np.regions.filter(r=>r.codeInReference).length,0);assert.match(np.note,/not Nepal/);
});
test('all paths and geometry bounds lie inside country viewbox; no invented coordinates',()=>{
 for(const code of Object.keys(admin1Index)){
  const d=data(code);
  assert.deepEqual(d.viewBox,[0,0,960,560]);
  for(const r of d.regions){
   if(r.path){assert.match(r.path,/^M(?:[\d., ]+Z(?:M|$))+$/);for(const xy of r.path.matchAll(/([\d.]+),([\d.]+)/g))assert.ok(Number(xy[1])>=0&&Number(xy[1])<=960&&Number(xy[2])>=0&&Number(xy[2])<=560)}
   if(r.bbox){assert.equal(r.bbox.length,4);assert.ok(r.bbox[0]>=0&&r.bbox[2]<=960&&r.bbox[1]>=0&&r.bbox[3]<=560&&r.bbox[2]>=r.bbox[0]&&r.bbox[3]>=r.bbox[1])}
   assert.ok(!('demand' in r)&&!('price' in r)&&!('supply' in r));
  }
 }
});
test('zoom region retains bounded minimum crop for tiny areas and rejects invalid bounds',()=>{
 const boxes=[[50,40,100,90],[900,540,905,545],[0,0,960,560],[400,300,400,300]];
 for(const b of boxes){const z=zoomRegionBox(b);assert.ok(z[0]>=0&&z[1]>=0&&z[0]+z[2]<=960.1&&z[1]+z[3]<=560.1);assert.ok(z[2]>=80&&z[3]>=70)}
 for(const bad of [null,[NaN,0,2,4],[5,5,1,2],[1000,0,1001,1]])assert.equal(zoomRegionBox(bad),null);
});

test('source inventory reconciles all archived records without promoting unsupported areas',()=>{const inv=JSON.parse(readFileSync(new URL('../data/admin1-source-inventory.json',import.meta.url),'utf8'));assert.equal(Object.values(inv).reduce((n,v)=>n+v.records,0),4596);assert.equal(Object.keys(inv).length,251);assert.equal(Object.values(inv).filter(v=>v.isoArea).length,249);assert.equal(Object.values(inv).filter(v=>v.publishedInPilot).length,41);for(const [code,v] of Object.entries(admin1Index)){assert.equal(inv[code].records,v.regions);assert.equal(inv[code].distinctCodes,v.distinctSourceCodes);assert.equal(inv[code].sourceRegions.length,v.regions)}assert.equal(inv.NP.exactCodeOverlap,0);assert.equal(inv.KE.exactCodeOverlap,0);assert.equal(admin1Availability('KE'),null);assert.equal(admin1Availability('NO'),null);});
test('self-contained Worker serves exactly allowed pilot admin1 assets and live-default UI has no initial synthetic data',async()=>{
 const {default:worker}=await import('../dist/server/index.js');const req=path=>worker.fetch(new Request('https://example.test/'+path));
 for(const code of Object.keys(admin1Index)){const r=await req('admin1/'+code+'.json');assert.equal(r.status,200);assert.equal((await r.json()).country,code)}
 assert.equal((await req('admin1/BV.json')).status,404);
 const page=await(await req('')).text();assert.match(page,/id="admin1Root"/);assert.match(page,/LIVE · Awaiting source/);assert.match(page,/No figures or news are invented/);
 const app=await(await req('app.js')).text();assert.match(app,/geo:'IN',mode:'live'/);
});
