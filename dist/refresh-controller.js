/** Selected-source refresh scheduler. The timer observes eligibility every minute,
 * not a promise of new observations or a request to the upstream every minute.
 * Browser visibility/online events call setEnvironment; UI owns rendering.
 */
export const POLL_MS = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;
const DEFAULT_POLICY={supported:false,static:false,successMs:HOUR,errorMs:300_000,maxBackoffMs:HOUR,staleAfterMs:62*DAY};

function asTimestamp(value){
  if(typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(value)) return null;
  const parsed=Date.parse(value);
  if(!Number.isFinite(parsed)) return null;
  if(value.length===10 && new Date(parsed).toISOString().slice(0,10)!==value)return null;
  return parsed;
}
export function retryAfterMs(header,now=Date.now()){
  if(typeof header!=='string')return 0;
  const text=header.trim();
  if(/^\d+$/.test(text)){
    const n=Number(text)*1000;
    return Number.isSafeInteger(n)?n:0;
  }
  const time=Date.parse(text);
  return Number.isFinite(time)?Math.max(0,time-now):0;
}
function latestObservation(payload){
  const dates=payload?.rows?.map(row=>asTimestamp(row?.observationDate)).filter(t=>t!==null)??[];
  return dates.length?Math.max(...dates):null;
}
const newEntry=()=>({payload:null,lastCheckedAt:null,lastAttemptAt:null,nextEligibleAt:0,error:null,failures:0,unsupported:false});

export function createRefreshController({fetchSelection,policyFor,onState=()=>{},now=Date.now,setTimer=setTimeout,clearTimer=clearTimeout,pollMs=POLL_MS}={}){
  if(typeof fetchSelection!=='function'||typeof policyFor!=='function')throw new TypeError('fetchSelection and policyFor required');
  let selection=null,policy={...DEFAULT_POLICY},key=null,active=null,timer=null,enabled=false,visible=true,online=true,disposed=false;
  const entries=new Map();
  const selectedEntry=()=>key===null?null:entries.get(key);
  function view(){
    const entry=selectedEntry(),t=now();
    const payload=policy.supported&&!policy.static?entry?.payload??null:null;
    const latest=latestObservation(payload);
    const status=disposed?'stopped':!policy.supported||entry?.unsupported?'unsupported':policy.static?'static':!online?'offline':!visible?'hidden':active?'pending':entry?.error?'error':payload?'ready':'idle';
    return {selection,status,enabled,payload,pending:Boolean(active),lastCheckedAt:policy.supported&&!policy.static?entry?.lastCheckedAt??null:null,lastAttemptAt:policy.supported&&!policy.static?entry?.lastAttemptAt??null:null,sourceRetrievedAt:asTimestamp(payload?.retrievedAt),observationAt:latest,stale:latest!==null&&t-latest>policy.staleAfterMs,error:entry?.error??null,nextEligibleAt:policy.supported&&!policy.static&&!entry?.unsupported?entry?.nextEligibleAt??0:null,canRequest:Boolean(!disposed&&policy.supported&&!policy.static&&!entry?.unsupported&&visible&&online&&!active&&t>=(entry?.nextEligibleAt??0))};
  }
  function emit(){onState(view());}
  function stopTimer(){if(timer!==null){clearTimer(timer);timer=null;}}
  function stopFlight(){if(active){const old=active;active=null;old.abort.abort();}}
  function schedule(){
    stopTimer();
    if(disposed||!enabled||!visible||!online||!policy.supported||policy.static||selectedEntry()?.unsupported)return;
    timer=setTimer(()=>{timer=null;refresh();},pollMs);
  }
  function noteFailure(entry,error){
    const t=now();entry.lastCheckedAt=t;entry.failures+=1;
    const retry=retryAfterMs(error?.retryAfter,t);
    const delay=Math.max(retry,Math.min(policy.maxBackoffMs,policy.errorMs*2**Math.min(entry.failures-1,10)));
    entry.nextEligibleAt=t+delay;
    entry.error={status:error?.status===429?'rate_limited':'unavailable',message:error?.status===429?'Source rate limit. Waiting before retry.':'Source request unavailable; no newer observation was recorded.'};
  }
  function refresh(){
    if(active)return active.promise;
    if(disposed||!policy.supported||policy.static||!visible||!online||selectedEntry()?.unsupported){emit();schedule();return Promise.resolve(view());}
    const entry=selectedEntry();
    if(!entry||now()<entry.nextEligibleAt){emit();schedule();return Promise.resolve(view());}
    const abort=new AbortController(),chosen=selection, chosenKey=key;
    entry.lastAttemptAt=now();
    const request={abort,promise:null};active=request;stopTimer();
    request.promise=Promise.resolve().then(()=>{
      if(disposed||abort.signal.aborted||active!==request||key!==chosenKey)return null;
      return fetchSelection(chosen,{signal:abort.signal});
    }).then(payload=>{
      if(disposed||abort.signal.aborted||active!==request||key!==chosenKey)return;
      if(!payload||!['retrieved','no_records','not_covered','unavailable'].includes(payload.status)||!Array.isArray(payload.rows))throw Error('Unexpected source response');
      if(payload.status==='unavailable')throw Error('Source unavailable');
      const t=now();entry.lastCheckedAt=t;entry.error=null;entry.failures=0;
      entry.unsupported=payload.status==='not_covered';entry.payload=entry.unsupported?null:payload;
      entry.nextEligibleAt=t+policy.successMs;
      // A client TTL prevents redundant HTTP checks even though the server also caches.
    }).catch(error=>{
      if(!disposed&&!abort.signal.aborted&&active===request&&key===chosenKey)noteFailure(entry,error);
    }).finally(()=>{
      if(active===request){active=null;emit();schedule();}
    }).then(view);
    emit();return request.promise;
  }
  function select(value){
    if(disposed)return;
    const p={...DEFAULT_POLICY,...policyFor(value)},nextKey=p.supported&&!p.static?String(p.key??''):null;
    if(p.supported&&!p.static&&!nextKey)throw TypeError('supported selection needs a key');
    if(nextKey!==key||p.static!==policy.static||p.supported!==policy.supported){stopTimer();stopFlight();}
    selection=value;policy=p;key=nextKey;
    if(key!==null&&!entries.has(key)){
      entries.set(key,newEntry());
      if(entries.size>64)entries.delete(entries.keys().next().value);
    }
    emit();schedule();
  }
  function setAuto(value){if(disposed)return;enabled=Boolean(value);emit();schedule();}
  function setEnvironment({isVisible=visible,isOnline=online}={}){
    if(disposed)return;visible=Boolean(isVisible);online=Boolean(isOnline);
    if(!visible||!online){stopTimer();stopFlight();}
    emit();schedule();
  }
  function dispose(){disposed=true;stopTimer();stopFlight();emit();}
  return {select,refresh,setAuto,setEnvironment,dispose,state:view};
}
