import test from 'node:test';
import assert from 'node:assert/strict';
import snapshot from '../data/hmrc-grain-imports-2026-12.json' with {type:'json'};
import {selectUKImports} from '../src/public/uk-imports.js';
import worker from '../dist/server/index.js';
test('UK grain published rows: source totals, partner count, zero flags and all selections',()=>{
 assert.deepEqual(snapshot.coverage,{sourceRows:1269,partnerCount:63,partnerRows:233,flowRows:18,zeroNetMassRows:4});
 for(const product of Object.keys(snapshot.products))for(const period of snapshot.periods)for(const flow of [1,3])assert.ok(selectUKImports(snapshot,product,period,flow).rows.length);
 const x=selectUKImports(snapshot,'1001','2026-10',1);assert.equal(x.total.reportedNetMassKg,'116506900');assert.equal(x.total.reportedValueGBP,'26466600');
 const y=selectUKImports(snapshot,'1006','2026-10',1);assert.equal(y.total.zeroNetMassRows,3);
 assert.equal(selectUKImports(snapshot,'1001','2026-09',1).total.zeroNetMassRows,1);
 const z=selectUKImports(snapshot,'1005','2026-10',3);assert.equal(z.total.reportedNetMassKg,'183518018');
});
test('invalid selection, duplicate and tampered data fail closed',()=>{
 assert.throws(()=>selectUKImports(snapshot,'1006','2026-11',1));assert.throws(()=>selectUKImports(snapshot,'1006','2026-10',2));
 const d=structuredClone(snapshot);d.partnersData[0].reportedNetMassKg='-1';let r=d.partnersData[0];assert.throws(()=>selectUKImports(d,r.product,r.period,r.flow));
 const dup=structuredClone(snapshot);dup.partnersData.push(dup.partnersData[0]);r=dup.partnersData[0];assert.throws(()=>selectUKImports(dup,r.product,r.period,r.flow));
 const diff=structuredClone(snapshot);diff.partnersData[0].reportedValueGBP='0';r=diff.partnersData[0];assert.throws(()=>selectUKImports(diff,r.product,r.period,r.flow));
});
test('actual Worker frozen data, openapi and HTML source',async()=>{
 const fetch=path=>worker.fetch(new Request('https://site.test'+path));
 const r=await fetch('/api/v1/uk-grain-imports');assert.equal(r.status,200);assert.deepEqual(await r.json(),snapshot);
 const o=await (await fetch('/api/v1/openapi.json')).json();assert.equal(o.info.version,'1.6.6');assert.ok(o.paths['/api/v1/uk-grain-imports']);
 const c=await (await fetch('/api/v1/catalog')).json();assert.equal(c.ukImports.country,'GB');
 const html=await(await fetch('/')).text();assert.match(html,/id="ukImportsPanel"/);assert.match(html,/not complete estimates/);assert.match(html,/Open Government Licence v3.0/);
 assert.equal((await fetch('/uk-imports.js')).status,200);assert.equal((await worker.fetch(new Request('https://site.test/api/v1/uk-grain-imports',{method:'POST'}))).status,405);
});
