import test from 'node:test';
import assert from 'node:assert/strict';
import snapshot from '../data/eurostat-monthly-imports-2026-12.json' with {type:'json'};
import {selectedImportRows} from '../src/public/monthly-imports.js';
import worker from '../dist/server/index.js';
import {openapi} from '../src/server/index.js';
test('fixed Eurostat cube preserves exact values, units, flags and missing months',()=>{
 assert.deepEqual(snapshot.coverage,{total:60,sourcePublished:33,missing:27,flaggedWithheld:0});
 assert.equal(snapshot.source.rawSHA256,'a1825560cc3ede9d5b3748f268372ee9c3986adecfcb109974c374e57f9c78e6');
 const d=selectedImportRows(snapshot,'DE','1001');
 assert.equal(d[0].sourceQuantity100kg,'3593346.08');assert.equal(d[0].tonnes,'359334.608');
 assert.equal(d[2].status,'not_reported');assert.equal(d[2].tonnes,null);
 assert.equal(selectedImportRows(snapshot,'ES','1005')[2].tonnes,'696991.911');
 assert.equal(new Set(snapshot.rows.map(r=>r.country+'/'+r.product+'/'+r.period)).size,60);
 assert.ok(snapshot.rows.filter(r=>r.status!=='source_published').every(r=>r.sourceQuantity100kg===null&&r.tonnes===null));
 assert.throws(()=>selectedImportRows(snapshot,'US','1006'));
 assert.throws(()=>selectedImportRows({...snapshot,rows:[]},'DE','1001'));
});
test('frozen endpoint, source provenance, static panel and script served by worker',async()=>{
 const r=await worker.fetch(new Request('https://site.test/api/v1/monthly-imports'));assert.equal(r.status,200);assert.deepEqual(await r.json(),snapshot);
 assert.equal((await worker.fetch(new Request('https://site.test/api/v1/monthly-imports',{method:'POST'}))).status,405);
 assert.ok(openapi.paths['/api/v1/monthly-imports']);assert.equal(openapi.info.version,'1.6.3');
 const page=await(await worker.fetch(new Request('https://site.test/'))).text();
 assert.match(page,/id="monthlyImportsPanel"/);assert.match(page,/HISTORICAL · NOT LIVE/);assert.match(page,/Eurostat is not responsible for modifications/);
 assert.equal((await worker.fetch(new Request('https://site.test/monthly-imports.js'))).status,200);
 const map=await(await worker.fetch(new Request('https://site.test/map?view=map-only'))).text();assert.doesNotMatch(map,/id="monthlyImportsPanel"/);
});
