import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {wdiContext,wdiCatalog,evidenceCountries,crossEvidence,openapi} from '../src/server/index.js';
import {configuredCoverage,countryName} from '../src/public/world-map.js';
const raw=readFileSync(new URL('../data/wdi-context-2026-12.json',import.meta.url));
const source=JSON.parse(raw);
const expectedSHA='c3c4724b3415d39e4a8ed4554293523ed624c4eac5f11a3192729f44d83136ee';
test('pinned WDI source preserves every value, reference year, units and explicit absence',()=>{
 assert.equal(createHash('sha256').update(raw).digest('hex'),expectedSHA);
 assert.equal(Object.keys(wdiCatalog.areas).length,217);assert.equal(Object.keys(evidenceCountries).length,218);
 let actual=0,unavailable=0,economies=0;
 const bySeries={};
 for(const [code,area] of Object.entries(source.areas)){
  const d=wdiContext(code);assert.equal(d.mode,'historical_snapshot');assert.equal(d.country,code);assert.equal(d.source.sourceAccessDate,source.retrievedAt);assert.equal(d.source.revisionDate,'2026-12-16');assert.equal(d.source.license,'CC BY 4.0');
  assert.equal(d.rows.length,3);
  for(const r of d.rows){
   const original=area.observations[r.id];assert.deepEqual(r,{id:r.id,...source.definitions[r.id],...original});
   if(r.status==='reported'){actual++;bySeries[r.id]=(bySeries[r.id]??0)+1;assert.ok(Number.isFinite(r.value)&&r.value>=0&&Number.isInteger(r.referenceYear))}
   else{unavailable++;assert.equal(r.value,null);assert.equal(r.referenceYear,null)}
  }
  if(d.rows.some(r=>r.status==='reported'))economies++;
 }
 assert.equal(actual,532);assert.equal(unavailable,119);assert.equal(economies,208);
 assert.deepEqual(bySeries,{'TM.VAL.MRCH.CD.WT':207,'SN.ITK.DEFC.ZS':168,'SN.ITK.MSFI.ZS':157});
 assert.equal(wdiContext('AF').rows[0].value,3381000000);assert.equal(wdiContext('AF').rows[1].value,27.8);assert.equal(wdiContext('AF').rows[2].value,77.8);
 assert.equal(wdiContext('PK').rows[0].value,67351000000);
 assert.equal(wdiContext('CN').rows[2].status,'not_in_source');assert.equal(wdiContext('CN').rows[2].value,null);
 assert.match(wdiContext('CN').rows[1].scope,/2.5 may indicate below 2.5/);
 for(const c of ['JG','XK']){assert.equal(countryName(c),null);assert.equal(wdiContext(c).status,'no_records');assert.ok(wdiContext(c).rows.every(r=>r.value===null))}
 assert.throws(()=>wdiContext('__proto__'));assert.throws(()=>wdiContext('BV'));
});
test('WDI map coverage is source-specific; catalogue areas do not imply observed values',()=>{
 const catalog={wdi:wdiCatalog};
 assert.match(configuredCoverage(catalog,'AF')[0],/3\/3 reported indicators/);
 assert.match(configuredCoverage(catalog,'CN')[0],/2\/3 reported indicators/);
 assert.deepEqual(configuredCoverage(catalog,'BV'),[]);assert.deepEqual(configuredCoverage(catalog,'JG'),[]);
});
test('historical WDI-only research uses no live calls; 31 live feed failures never substitute static context',async()=>{
 const calls=[];const nope=()=>{calls.push('unexpected');throw Error('No network')};
 const providers={snapshot:nope,prices:nope,food:nope,production:nope};
 const d=await crossEvidence('CN','bread',providers);assert.deepEqual(calls,[]);
 const find=(x,id)=>x.sections.find(s=>s.id===id);
 assert.equal(find(d,'search').status,'not_covered');
 assert.equal(find(d,'trade').records[0].value,2587779000000);assert.match(find(d,'trade').label,/WDI snapshot/);
 assert.equal(find(d,'food').status,'partial');assert.equal(find(d,'food').records[1].value,null);
 const empty=await crossEvidence('XK','bread',providers);assert.deepEqual(calls,[]);
 assert.equal(find(empty,'food').status,'no_records');assert.ok(find(empty,'food').records.every(r=>r.value===null));
 const unavailable=await crossEvidence('IN','bread',providers);assert.equal(calls.length,2);
 assert.equal(find(unavailable,'trade').status,'unavailable');assert.equal(find(unavailable,'food').status,'unavailable');
});
test('built Worker serves bounded WDI API and preserves unknown-country and legacy live-feed validation without network',async()=>{
 const {default:worker}=await import('../dist/server/index.js');
 const old=globalThis.fetch;const calls=[];globalThis.fetch=async url=>{calls.push(url);throw Error('Unexpected network')};
 try{
  const req=p=>worker.fetch(new Request('https://example.test/'+p));
  const r=await req('api/v1/wdi-context?country=AF');assert.equal(r.status,200);assert.equal((await r.json()).rows[0].value,3381000000);
  assert.equal((await req('api/v1/wdi-context?country=BV')).status,400);
  assert.equal((await req('api/v1/snapshot?country=CN&mode=live')).status,400);
  const e=await req('api/v1/evidence?country=CN&commodity=rice');assert.equal(e.status,200);assert.deepEqual(calls,[]);
  const catalog=await (await req('api/v1/catalog')).json();assert.deepEqual(catalog.wdi,wdiCatalog);
  assert.ok(openapi.paths['/api/v1/wdi-context']);assert.equal(openapi.components.schemas.WDISnapshot.properties.rows.maxItems,3);
  assert.match(await (await req('')).text(),/id="wdiPanel"/);
 }finally{globalThis.fetch=old}
});
