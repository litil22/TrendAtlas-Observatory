import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cropReference,sourceStatus,zoomBox,panBox} from '../src/public/map-insights.js';
const data=JSON.parse(readFileSync(new URL('../data/production-qcl.json',import.meta.url),'utf8'));
test('precomputed crop card exactly matches source snapshot and flag-A latest overlap',()=>{
 const result=cropReference(data),stored=JSON.parse(readFileSync(new URL('../src/public/map-crop-reference.json',import.meta.url),'utf8'));
 assert.deepEqual(stored,result);assert.ok(result.byCountry.BR);assert.equal(result.byCountry.BV,undefined);
 for(const [code,d] of Object.entries(result.byCountry)){assert.ok(d.compared>=2&&d.compared<=3);for(const r of [...d.high,...d.low])assert.ok(data.series[code][r.crop].some(x=>x.year===d.year&&x.value===r.value&&x.flag==='A'&&x.status==='reported'));assert.ok(d.high[0].value>=d.low[0].value);}
 const fixture={...data,years:[2024,2023],series:{ZZ:{maize:[{year:2024,value:9,flag:'E',status:'reported'},{year:2023,value:5,flag:'A',status:'reported'}],rice:[{year:2024,value:4,flag:'A',status:'reported'},{year:2023,value:5,flag:'A',status:'reported'}],wheat:[{year:2023,value:3,flag:'A',status:'reported'}]}}};
 const row=cropReference(fixture).byCountry.ZZ;assert.equal(row.year,2023);assert.equal(row.high.length,2);assert.equal(row.low[0].value,3);
});
test('source state requires actual matching live receipt, rejects demo and unavailable',()=>{
 const receipt={id:'google',status:'retrieved',retrievedAt:'2026-12-30T12:00:00Z'};
 assert.equal(sourceStatus({country:'BR',mode:'demo',sources:[receipt]},'BR').state,'error');
 assert.equal(sourceStatus({country:'IN',mode:'live',sources:[receipt]},'BR').state,'error');
 assert.equal(sourceStatus({country:'BR',mode:'live',sources:[{...receipt,status:'unavailable'}]},'BR').state,'unavailable');
 assert.equal(sourceStatus({country:'BR',mode:'live',sources:[{...receipt,retrievedAt:null}]},'BR').state,'unavailable');
 assert.equal(sourceStatus({country:'BR',mode:'live',sources:[receipt]},'BR').state,'retrieved');
});
test('viewport zoom and pan bounded',()=>{const b=zoomBox([0,0,1000,500],.01);assert.equal(b[2],125);assert.equal(b[3],62.5);assert.deepEqual(panBox(b,10000,-10000),[875,0,125,62.5]);assert.deepEqual(zoomBox(b,100),[0,0,1000,500]);});
test('built worker map route and assets; dashboard link, exit and no dashboard panels in map page',async()=>{
 const {default:worker}=await import('../dist/server/index.js');const get=path=>worker.fetch(new Request('https://example.test'+path));
 const home=await(await get('/')).text();assert.match(home,/href="\/map\?country=IN&amp;view=map-only"/);assert.match(home,/Global Market Intelligence/);
 for(const path of ['/map','/map/','/map.html']){const r=await get(path);assert.equal(r.status,200);const html=await r.text();assert.match(html,/Exit Full View/);assert.match(html,/id="globalMapRoot"/);assert.doesNotMatch(html,/id="(?:consumerPanel|evidencePanel|wdiPanel|pricePanel)"/)}
 for(const path of ['/map-page.js','/map-insights.js','/map-page.css','/map-crop-reference.json','/source-status.js'])assert.equal((await get(path)).status,200);
 assert.equal((await get('/map/nope')).status,404);
});

test('Map corner icon is accessible, direct map-only URL and return icon',async()=>{
 const {default:worker}=await import('../dist/server/index.js');
 const html=await(await worker.fetch(new Request('https://example.test/'))).text();
 assert.match(html,/<h1>Global Market Live Update<\/h1>/);
 assert.match(html,/id="inlineFullMapLink" href="\/map\?country=IN&amp;view=map-only" aria-label="Expand map only"/);
 assert.doesNotMatch(html,/id="fullMapLink"/);
 const map=await(await worker.fetch(new Request('https://example.test/map?country=PK&view=map-only'))).text();
 assert.match(map,/id="collapseMap"[^>]*aria-label="Exit enlarged map and return to dashboard"/);
 assert.match(map,/id="mapControls"/);assert.doesNotMatch(map,/id="worldPopFoodPanel"/);
});
