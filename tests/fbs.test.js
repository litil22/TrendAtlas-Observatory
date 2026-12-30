import test from 'node:test';
import assert from 'node:assert/strict';
import {fbsCatalog,fbsBalances,supportedFBSPair,crossEvidence,openapi} from '../src/server/index.js';
import fbsData from '../data/fbs-2026-12.json' with {type:'json'};
import worker from '../dist/server/index.js';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
test('Exact immutable public filtered snapshot; source/coverage and unique cell identity',()=>{
 assert.equal(createHash('sha256').update(readFileSync(new URL('../data/fbs-2026-12.json',import.meta.url))).digest('hex'),'ce61e9bddaa3ddfadc4af15eeab8a9c005bdda5b6e99fe243dc16908490384c7');
 assert.equal(fbsData.cells.length,1950);assert.equal(new Set(fbsData.cells.map(r=>[r.iso2,r.fbsCode,r.elementCode,r.year].join(':'))).size,1950);
 assert.equal(Object.keys(fbsCatalog.countries).length,26);assert.equal(Object.keys(fbsCatalog.products).length,5);
 assert.equal(fbsCatalog.revisionDate,'2026-12-21');assert.match(fbsCatalog.sourceAccessDate,/2026-12-30T20:15:11/);
});
test('Only source E domestic supply estimates visible, all I and anomalous values withheld',()=>{
 const statuses={};
 for(const r of fbsData.cells){statuses[r.status]=(statuses[r.status]??0)+1;assert.equal(r.unit,'1000 t');assert.equal(r.sourceNote,null);
 if(r.status==='estimated'){assert.equal(r.sourceFlag,'E');assert.equal(r.elementCode,'5301');assert.ok(Number.isFinite(r.value)&&r.value>=0)}else assert.equal(r.value,null);
 }
 assert.deepEqual(statuses,{withheld_imputed:1528,estimated:388,not_in_source:32,withheld_negative_source_quantity:2});
 assert.equal(fbsData.cells.filter(r=>r.year===2024&&r.status==='estimated').length,129);
});
test('All selected group/country endpoints retain 15 cells; Afghanistan exact E and missing imports, China mainland identity',()=>{
 for(const [geo,c] of Object.entries(fbsCatalog.countries))for(const product of c.products){const d=fbsBalances(geo,product);assert.equal(d.rows.length,15);assert.deepEqual(d.rows,fbsData.cells.filter(r=>r.iso2===geo&&r.fbsCode===product));assert.equal(d.official,0);assert.match(d.scope,/no shortage inference/)}
 const d=fbsBalances('AF','S2511'),r=d.rows.find(r=>r.year===2024&&r.elementCode==='5301');assert.equal(r.value,8652);assert.equal(r.sourceFlag,'E');assert.equal(d.rows.find(r=>r.year===2024&&r.elementCode==='5611').value,null);
 assert.equal(fbsBalances('CN','S2511').rows[0].sourceAreaName,'China, mainland');
 assert.equal(fbsBalances('KE','S2513').rows.find(r=>r.year===2024&&r.elementCode==='5301').status,'withheld_negative_source_quantity');
});
test('Invalid and unsupported country/group never substituted; built worker actual endpoint and schema',async()=>{
 assert.equal(supportedFBSPair('SS','S2511'),false);assert.equal(fbsBalances('SS','S2511').status,'not_covered');
 for(const [query,status] of [['country=AF&product=S2511',200],['country=SS&product=S2511',200],['country=__proto__&product=S2511',400],['country=AF&product=wheat',400]]){const r=await worker.fetch(new Request('https://site.test/api/v1/food-balances?'+query));assert.equal(r.status,status);if(status===200){const d=await r.json();assert.ok(d.rows.every(x=>x.sourceFlag!=='I'||x.value===null));}}
 assert.ok(openapi.paths['/api/v1/food-balances']);assert.equal(openapi.components.schemas.CrossEvidence.properties.sections.maxItems,8);
});
test('Cross-source FBS is broad product group only, no additional remote requests or flour substitution',async()=>{
 let calls=0;const providers={snapshot:async()=>{calls++;throw Error('mock')},prices:async()=>{calls++;throw Error('mock')},food:async()=>{calls++;throw Error('mock')},production:()=>{throw Error('mock')}};
 const d=await crossEvidence('AF','wheat',providers);assert.equal(calls,0);const f=d.sections.find(x=>x.id==='fbs');assert.equal(f.status,'partial');assert.equal(f.records.length,15);assert.ok(f.records.every(r=>r.commodityScope.includes('related broad group only')));assert.equal(f.records.find(r=>r.referencePeriod==='2024'&&r.label==='Domestic supply quantity').value,8652);
 const flour=await crossEvidence('AF','wheat_flour',providers);assert.equal(flour.sections.find(x=>x.id==='fbs').status,'not_covered');assert.equal(calls,0);
});

test('Decorative brand pulse and selected live-mode pulse are separate from actual receipts and respect reduced motion',async()=>{
 for(const path of ['/','/map']){const page=await(await worker.fetch(new Request('https://site.test'+path))).text();assert.match(page,/class="logo" aria-hidden="true"/);assert.match(page,/class="brand-name">Trend/)}
 const css=await(await worker.fetch(new Request('https://site.test/theme-monochrome.css'))).text();
 assert.match(css,/atlas-signal-pulse 2.4s ease-in-out infinite/);assert.match(css,/#live\[aria-pressed=true\]::before/);assert.match(css,/prefers-reduced-motion:reduce/);
 assert.match(css,/\.source-indicator\[data-state=fetching\]::before\{animation/);
 const page=await(await worker.fetch(new Request('https://site.test/'))).text();assert.match(page,/not a claim of source freshness/);
});

test('Default real dashboard selects automatic minute checks with visible pause control; map has no auto polling',async()=>{
 const page=await(await worker.fetch(new Request('https://site.test/'))).text(),map=await(await worker.fetch(new Request('https://site.test/map'))).text();
 assert.match(page,/id="auto" type="checkbox" checked/);assert.match(page,/Check selected live dashboard every minute/);assert.match(page,/uncheck to pause/);assert.match(page,/provider cache at least 5 minutes/);assert.doesNotMatch(map,/id="auto"/);
});
