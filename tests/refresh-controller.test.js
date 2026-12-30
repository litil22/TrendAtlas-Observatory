import test from 'node:test';
import assert from 'node:assert/strict';
import {createRefreshController,retryAfterMs,POLL_MS} from '../src/public/refresh-controller.js';
import {createPriceRefresh,pricePolicy} from '../src/public/price-refresh-adapter.js';
import worker from '../src/server/index.js';

const initial=Date.parse('2026-12-30T12:00:00Z');
const sec=1000, min=60*sec, hour=60*min;
const valid={country:'KE',product:'maize',mode:'live'};
const other={country:'NG',product:'rice',mode:'live'};
const knownCatalog=await (await worker.fetch(new Request('https://example.test/api/v1/catalog'))).json();
const calls=[];
const result=(selection=valid,extra={})=>({schemaVersion:1,country:selection.country,product:selection.product,status:'retrieved',retrievedAt:'2026-12-30T11:45:00Z',rows:[{observationDate:'2026-11-15'}],...extra});
function fakeClock(){
 let time=initial,id=0;const queued=new Map();
 return {now:()=>time,setTimer:(fn,delay)=>{const next=++id;queued.set(next,{fn,at:time+delay});return next;},clearTimer:n=>queued.delete(n),pending:()=>queued.size, async flush(){for(let x=0;x<20;x++)await Promise.resolve();}, async advance(ms){const until=time+ms;while(true){const upcoming=[...queued].filter(([,v])=>v.at<=until).sort((a,b)=>a[1].at-b[1].at)[0];if(!upcoming)break;const [n,v]=upcoming;queued.delete(n);time=v.at;v.fn();await this.flush();}time=until;await this.flush();}};
}
function setup(fetcher=async(s)=>result(s)){
 const clock=fakeClock(),seen=[],out=[];
 const controller=createRefreshController({fetchSelection:(s,opts)=>{seen.push({s,opts});return fetcher(s,opts)},policyFor:s=>pricePolicy(knownCatalog,s),onState:v=>out.push(v),now:clock.now,setTimer:clock.setTimer,clearTimer:clock.clearTimer});
 controller.select(valid);return {controller,clock,seen,out};
}

test('manual refresh calls only the existing v0.9 selected price endpoint and reuses TTL',async()=>{
 const clock=fakeClock(),requests=[];
 const controller=createPriceRefresh({getCatalog:()=>knownCatalog,fetcher:async(url,options)=>{requests.push({url,options});return new Response(JSON.stringify(result()))},onState:()=>{},...clock});
 controller.select(valid);await controller.refresh();await controller.refresh();
 assert.equal(requests.length,1);assert.equal(requests[0].url,'./api/v1/market-prices?country=KE&product=maize');assert.equal(requests[0].options.signal.aborted,false);
 assert.equal(controller.state().lastCheckedAt,initial);assert.equal(controller.state().sourceRetrievedAt,Date.parse('2026-12-30T11:45:00Z'));assert.equal(controller.state().observationAt,Date.parse('2026-11-15'));
 await clock.advance(hour-min);await controller.refresh();assert.equal(requests.length,1);assert.equal(controller.state().lastCheckedAt,initial);
 await clock.advance(min);await controller.refresh();assert.equal(requests.length,2);controller.dispose();
});

test('60-second auto poll checks eligibility only; one HTTP attempt per matching TTL',async()=>{
 const {controller,clock,seen}=setup();controller.setAuto(true);
 await clock.advance(POLL_MS);assert.equal(seen.length,1);
 await clock.advance(hour-min);assert.equal(seen.length,1);
 await clock.advance(min);assert.equal(seen.length,2);
 controller.setAuto(false);await clock.advance(hour*2);assert.equal(seen.length,2);assert.equal(clock.pending(),0);
});

test('single pending promise shared across repeated button presses',async()=>{
 let resolve;const {controller,clock,seen}=setup(()=>new Promise(r=>resolve=r));
 const a=controller.refresh(),b=controller.refresh();assert.equal(a,b);await clock.flush();assert.equal(seen.length,1);assert.equal(controller.state().pending,true);
 resolve(result());await a;assert.equal(controller.state().pending,false);assert.equal(controller.state().status,'ready');
});

test('selection change aborts older request, ignores late outcome, and never requests other areas',async()=>{
 let resolveOld;const {controller,clock,seen,out}=setup(s=>s.country==='KE'?new Promise(r=>resolveOld=r):Promise.resolve(result(s,{rows:[{observationDate:'2026-12-20'}]})));
 const first=controller.refresh();await clock.flush();controller.select(other);
 assert.equal(seen[0].opts.signal.aborted,true);assert.equal(controller.state().payload,null);
 await controller.refresh();resolveOld(result());await first;
 assert.deepEqual(seen.map(x=>x.s.country),['KE','NG']);assert.equal(controller.state().payload.country,'NG');assert.equal(controller.state().observationAt,Date.parse('2026-12-20'));
 assert.equal(out.at(-1).payload.country,'NG');
});

test('selection changed before queued request starts makes no old request',async()=>{
 const {controller,seen}=setup();const first=controller.refresh();controller.select(other);await first;await controller.refresh();assert.deepEqual(seen.map(x=>x.s.country),['NG']);
});

test('hidden or offline state aborts pending and prevents auto/manual HTTP; resume checks only future tick',async()=>{
 let resolve;const {controller,clock,seen}=setup(()=>new Promise(r=>resolve=r));controller.setAuto(true);const first=controller.refresh();await clock.flush();controller.setEnvironment({isVisible:false});assert.equal(seen[0].opts.signal.aborted,true);
 await controller.refresh();await clock.advance(hour);assert.equal(seen.length,1);assert.equal(controller.state().status,'hidden');resolve(result());await first;assert.equal(controller.state().payload,null);
 controller.setEnvironment({isVisible:true,isOnline:false});await controller.refresh();await clock.advance(hour);assert.equal(seen.length,1);assert.equal(controller.state().status,'offline');
 controller.setEnvironment({isOnline:true});await clock.advance(min-1);assert.equal(seen.length,1);await clock.advance(1);assert.equal(seen.length,2);controller.dispose();resolve(result());
});

test('429 retry-after and exponential failure backoff; no immediate manual bypass',async()=>{
 const error=new Error('rate limited');error.status=429;error.retryAfter='900';let failures=0;const {controller,clock,seen}=setup(()=>{failures++;if(failures===1)throw error;if(failures===2)throw Error('network');return result();});controller.setAuto(true);await controller.refresh();assert.equal(controller.state().error.status,'rate_limited');assert.equal(controller.state().nextEligibleAt,initial+15*min);
 await controller.refresh();await clock.advance(14*min);assert.equal(seen.length,1);await clock.advance(min);assert.equal(seen.length,2);assert.equal(controller.state().nextEligibleAt,initial+25*min);
 await clock.advance(10*min);assert.equal(seen.length,3);assert.equal(controller.state().status,'ready');
 assert.equal(retryAfterMs(new Date(initial+10*min).toUTCString(),initial),10*min);assert.equal(retryAfterMs('invalid',initial),0);controller.dispose();
});

test('HTTP200 unavailable response retains earlier observation as cached and backs off',async()=>{
 let count=0;const {controller,clock}=setup(()=>++count===1?result():result(valid,{status:'unavailable',retrievedAt:null,rows:[]}));await controller.refresh();await clock.advance(hour);await controller.refresh();
 const state=controller.state();assert.equal(state.status,'error');assert.equal(state.observationAt,Date.parse('2026-11-15'));assert.equal(state.lastCheckedAt,initial+hour);assert.equal(state.sourceRetrievedAt,Date.parse('2026-12-30T11:45:00Z'));assert.equal(state.nextEligibleAt,initial+hour+5*min);
});

test('unsupported pairs, demo, static snapshots and provider not_covered do not auto-poll',async()=>{
 const {controller,clock,seen}=setup(()=>result(valid,{status:'not_covered',rows:[],retrievedAt:null}));controller.setAuto(true);controller.select({...valid,mode:'demo'});await controller.refresh();await clock.advance(hour);assert.equal(seen.length,0);
 controller.select({...valid,country:'IN'});await controller.refresh();await clock.advance(hour);assert.equal(seen.length,0);assert.equal(controller.state().status,'unsupported');
 controller.select(valid);await controller.refresh();await clock.advance(hour);assert.equal(seen.length,1);assert.equal(controller.state().status,'unsupported');assert.equal(clock.pending(),0);
 const stat=createRefreshController({fetchSelection:()=>{throw Error('must not fetch')},policyFor:()=>({supported:true,static:true}),now:clock.now,setTimer:clock.setTimer,clearTimer:clock.clearTimer});stat.select({source:'WFP_snapshot'});stat.setAuto(true);await stat.refresh();assert.equal(stat.state().status,'static');assert.equal(clock.pending(),0);
});

test('separate checked and observed dates, source-specific stale classification, empty no_records',async()=>{
 const {controller}=setup(s=>result(s));await controller.refresh();assert.equal(controller.state().stale,false);controller.select(other);await controller.refresh();assert.equal(controller.state().stale,true);
 const empty=setup(()=>result(valid,{status:'no_records',rows:[]}));await empty.controller.refresh();assert.equal(empty.controller.state().observationAt,null);assert.equal(empty.controller.state().stale,false);assert.equal(empty.controller.state().payload.status,'no_records');
});

test('adapter rejects mismatched payload and exposes Retry-After without API key',async()=>{
 let attempts=0;const clock=fakeClock(),c=createPriceRefresh({getCatalog:()=>knownCatalog,fetcher:async(url,opts)=>{attempts++;assert.deepEqual(Object.keys(opts.headers),['Accept']);return attempts===1?new Response('',{status:429,headers:{'Retry-After':'1200'}}):new Response(JSON.stringify(result(other)))},...clock});c.select(valid);await c.refresh();assert.equal(c.state().nextEligibleAt,initial+20*min);await clock.advance(20*min);await c.refresh();assert.equal(c.state().error.status,'unavailable');assert.equal(c.state().payload,null);
});
