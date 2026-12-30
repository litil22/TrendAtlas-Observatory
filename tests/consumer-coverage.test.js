import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {consumerCountries,countries,consumerCoverage,live,crossEvidence,parseRSS,sourceRetryUntil} from '../src/server/index.js';
const original=JSON.parse(readFileSync(new URL('../data/consumer-coverage-2026-12.json',import.meta.url)));
const now=Date.parse('2026-12-30T20:20:00Z');
const rss=geo=>'<rss><channel><link>https://trends.google.com/trending/rss?geo='+geo+'</link><item><title>rice recipe</title><ht:approx_traffic>1,000+</ht:approx_traffic><pubDate>Wed, 30 Dec 2026 19:00:00 GMT</pubDate></item></channel></rss>';
test('documented 125 Google selector configurations stay separate from original 31 annual context countries',()=>{
 assert.equal(Object.keys(consumerCountries).length,125);assert.equal(Object.keys(countries).length,31);assert.equal(consumerCoverage.newSampleCount,6);
 assert.deepEqual(Object.keys(consumerCountries).sort(),original.countries.map(r=>r.geo).sort());
 for(const c of ['CN','AF','SS','__proto__'])assert.ok(!Object.hasOwn(consumerCountries,c));
 for(const code of Object.keys(countries))assert.deepEqual(consumerCountries[code],countries[code]);
 assert.deepEqual(Object.values(consumerCoverage.areas).filter(r=>r.feedVerification==='sample-verified').map(r=>r.geo).sort(),['BD','EG','KR','PK','SA','TR']);
});
test('new selector-configured area fetches only its RSS; mismatched geo and limits fail closed without fallback',async()=>{
 let calls=[];const f=async url=>{calls.push(url);return new Response(rss('PK'))};
 const d=await live('PK',f,now);assert.deepEqual(calls,['https://trends.google.com/trending/rss?geo=PK']);assert.equal(d.sources.length,1);assert.equal(d.rows[0].traffic,'1,000+');assert.equal(d.trade,null);
 const wrong=await live('PK',async()=>new Response(rss('US')),now);assert.equal(wrong.sources[0].status,'unavailable');assert.equal(wrong.rows.length,0);assert.throws(()=>parseRSS(rss('US'),'PK',now));
 for(const c of ['AF','CN'])await assert.rejects(live(c,f,now));assert.equal(calls.length,1);
 const denial=await live('PK',async()=>new Response('rate limited',{status:429,headers:{'Retry-After':'900'}}),now);assert.equal(denial.sources[0].retryUntil,new Date(now+900000).toISOString());assert.match(denial.sources[0].note,/No alternate/);
 assert.equal(sourceRetryUntil({status:403},now),new Date(now+3600000).toISOString());assert.equal(sourceRetryUntil({status:503},now),null);
});
test('expanded search and separate historical WDI context work without live annual calls',async()=>{
 let calls=[];const no=()=>{throw Error('Wrong provider')};
 const d=await crossEvidence('PK','rice',{snapshot:async geo=>{calls.push(geo);return live(geo,async()=>new Response(rss(geo)),now)},food:no,prices:no,production:no},now);
 assert.deepEqual(calls,['PK']);const s=id=>d.sections.find(x=>x.id===id);
 assert.equal(s('search').status,'retrieved');assert.match(s('trade').label,/WDI snapshot/);assert.equal(s('trade').records[0].value,67351000000);
});
test('Worker new Google selected routes no other network; denied source retry cached; original food endpoint unchanged',async()=>{
 const {default:worker}=await import('../dist/server/index.js');const old=globalThis.fetch,calls=[];
 globalThis.fetch=async url=>{calls.push(String(url));return new Response('forbidden',{status:403})};
 try{
  const req=path=>worker.fetch(new Request('https://example.test/api/v1/'+path));
  for(let i=0;i<2;i++){const r=await req('snapshot?country=KR&mode=live');assert.equal(r.status,200);assert.equal((await r.json()).sources[0].status,'unavailable')}
  assert.deepEqual(calls,['https://trends.google.com/trending/rss?geo=KR']);assert.equal((await req('snapshot?country=AF&mode=live')).status,400);assert.equal((await req('food-security?country=KR')).status,400);
  const c=await (await req('catalog')).json();assert.equal(Object.keys(c.consumerCountries).length,125);assert.equal(Object.keys(c.countries).length,31);
 }finally{globalThis.fetch=old}
});
