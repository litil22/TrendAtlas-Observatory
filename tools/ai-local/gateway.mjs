import {randomBytes,createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
export const ids = ['beginningStocks','production','imports','domesticUse','exports','endingStocks'];
const models = {openai:'gpt-6-luna',gemini:'gemini-3.1-flash-lite'};
const sourceUrl='https://www.usda.gov/sites/default/files/documents/oce-wasde-report-data-2026-12.csv';
const digest='50e195f85d3211ca08835bad9fb7001de894fe0d89ba9f67d72abcaa0039b617';
export function loadEvidence() {
  const bytes=readFileSync(new URL('../../data/wasde-2026-12.json', import.meta.url));
  if(createHash('sha256').update(bytes).digest('hex')!==digest) throw Error('Evidence integrity check failed');
  return JSON.parse(bytes);
}
export function configFrom(env=process.env) {
  const enabled=env.TRENDATLAS_AI_ENABLED==='1';
  if(!enabled) return {enabled:false};
  const provider=env.TRENDATLAS_AI_PROVIDER;
  if(!Object.hasOwn(models,provider)||env.TRENDATLAS_AI_OPERATOR_CONFIRMED!=='1') throw Error('Invalid local operator configuration');
  const key=env[provider==='openai'?'OPENAI_API_KEY':'GEMINI_API_KEY'];
  if(typeof key!=='string'||!key.trim()||key.length>2048||/[\r\n]/.test(key)) throw Error('Missing or invalid server credential');
  return {enabled,provider,model:models[provider],key};
}
const schema={type:'object',properties:{selectedIds:{type:'array',items:{type:'string',enum:ids},minItems:1,maxItems:3}},required:['selectedIds'],additionalProperties:false};
function selected(obj) {
  if(!obj||Array.isArray(obj)||Object.keys(obj).length!==1||!Array.isArray(obj.selectedIds)||obj.selectedIds.length<1||obj.selectedIds.length>3||new Set(obj.selectedIds).size!==obj.selectedIds.length||obj.selectedIds.some(x=>!ids.includes(x))) throw Error('invalid response');
  return obj.selectedIds;
}
async function boundedJson(response) {
  if(!response.ok||!response.body) throw Error('provider request failed');
  const reader=response.body.getReader(); const chunks=[];let length=0;
  try {for(;;){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>65536){await reader.cancel();throw Error('response too large');}chunks.push(Buffer.from(value));}} finally {reader.releaseLock();}
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
export async function providerCall(config, evidence, fetcher=fetch) {
  const instructions='Select one to three relevant fact IDs for a neutral report overview. Do not infer shortages, demand, prices, changes, or other facts. Return only JSON matching schema. No prose, tools, browsing, URLs or numbers in output.';
  const prompt=JSON.stringify(evidence); if(Buffer.byteLength(prompt)>4096)throw Error('evidence too large');
  const isOpen=config.provider==='openai';
  const url=isOpen?'https://api.openai.com/v1/responses':'https://generativelanguage.googleapis.com/v1beta/interactions';
  const headers={'content-type':'application/json',...(isOpen?{authorization:'Bearer '+config.key}:{'x-goog-api-key':config.key,'Api-Revision':'2026-05-20'})};
  const body=isOpen?{model:config.model,input:prompt,instructions,store:false,max_output_tokens:128,reasoning:{effort:'none'},tools:[],text:{format:{type:'json_schema',name:'highlight_ids',strict:true,schema}}}:{model:config.model,input:instructions+'\n'+prompt,store:false,generation_config:{max_output_tokens:128,thinking_level:'minimal',thinking_summaries:'none',tool_choice:'none'},response_format:{type:'text',mime_type:'application/json',schema}};
  const res=await fetcher(url,{method:'POST',headers,body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(15000)});
  const data=await boundedJson(res);if(data.status!=='completed')throw Error('incomplete response');
  let texts;
  if(isOpen){
    if(!Array.isArray(data.output)||data.output.some(x=>!['message','reasoning'].includes(x.type)))throw Error('unexpected output');
    const messages=data.output.filter(x=>x.type==='message');
    if(messages.length!==1||messages[0].role!=='assistant'||!Array.isArray(messages[0].content)||messages[0].content.some(x=>x.type!=='output_text'))throw Error('unexpected output');
    texts=messages[0].content.map(x=>x.text);
  }else{
    if(!Array.isArray(data.steps)||data.steps.some(x=>!['model_output','thought'].includes(x.type)))throw Error('unexpected output');
    const messages=data.steps.filter(x=>x.type==='model_output');
    if(messages.length!==1||!Array.isArray(messages[0].content)||messages[0].content.some(x=>x.type!=='text'))throw Error('unexpected output');
    texts=messages[0].content.map(x=>x.text);
  }
  if(texts.length!==1||typeof texts[0]!=='string')throw Error('unexpected output');
  return selected(JSON.parse(texts[0]));
}
const exact=(obj,keys)=>obj && !Array.isArray(obj) && typeof obj==='object' && Object.keys(obj).length===keys.length && keys.every(k=>Object.hasOwn(obj,k));
export function createGateway({config,evidence,port=8765,callProvider=providerCall,now=Date.now}){
  const host='127.0.0.1:'+port, origin='http://'+host; const pending=new Map(); let attempts=[],busy=false;
  const headers={'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer','x-frame-options':'DENY','content-security-policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"};
  const json=(status,obj,extra={})=>({status,headers:{...headers,'content-type':'application/json; charset=utf-8',...extra},body:JSON.stringify(obj)});
  const err=(status,error,extra)=>json(status,{error},extra);
  const files={'/':['index.html','text/html; charset=utf-8'],'/app.js':['app.js','text/javascript; charset=utf-8'],'/style.css':['style.css','text/css; charset=utf-8']};
  const catalog=evidence.records.map(({countryCode,countryName,commodity,marketYear,periodStatus})=>({countryCode,countryName,commodity,marketYear,periodStatus}));
  const factOf=r=>({countryCode:r.countryCode,countryName:r.countryName,commodity:r.commodity,marketYear:r.marketYear,periodStatus:r.periodStatus,projEstFlag:r.projEstFlag,unit:r.unit,reportTitle:r.reportTitle,releaseDate:r.releaseDate,wasdeNumber:r.wasdeNumber,sourceUrl,interpretationLimit:evidence.source.interpretationLimit,facts:ids.map(id=>({id,sourceAttribute:r.metrics[id].sourceAttribute,sourceValue:r.metrics[id].sourceValue}))});
  const preflight=(method,h)=>{
    if(h.host!==host||h['x-forwarded-host']||h.forwarded)return err(403,'Local host required');
    if(h['sec-fetch-site']&&!['same-origin','none'].includes(h['sec-fetch-site']))return err(403,'Cross-site requests denied');
    if(method==='POST'&&h.origin!==origin)return err(403,'Same-origin request required');
    return null;
  };
  async function handle({method,path,headers:h,body=''}) {
    const blocked=preflight(method,h);if(blocked)return blocked;
    if(method==='GET'){
      if(path==='/api/catalog')return json(200,{enabled:config.enabled,catalog,provider:config.provider??null,model:config.model??null});
      if(Object.hasOwn(files,path)){const [f,type]=files[path];return {status:200,headers:{...headers,'content-type':type},body:readFileSync(new URL(f,import.meta.url))};}
    }
    if(method!=='POST'||!['/api/prepare','/api/summarize'].includes(path))return err(404,'Not found');
    if(!config.enabled)return err(403,'Local AI disabled');
    if(!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(h['content-type']??''))return err(415,'JSON required');
    if(Buffer.byteLength(body)>2048)return err(413,'Body too large');
    let obj;try{obj=JSON.parse(body);}catch{return err(400,'Invalid JSON');}
    const t=now();for(const [n,p] of pending)if(p.expires<=t)pending.delete(n);
    if(path==='/api/prepare'){
      if(!exact(obj,['countryCode','commodity','marketYear'])||Object.values(obj).some(x=>typeof x!=='string'||x.length>32))return err(400,'Invalid selection');
      const r=evidence.records.find(x=>Object.entries(obj).every(([k,v])=>x[k]===v));
      if(!r)return err(404,'No matching source record');
      if(pending.size>=32)return err(429,'Too many pending preparations');
      const fact=factOf(r),nonce=randomBytes(32).toString('base64url');
      pending.set(nonce,{fact,expires:t+120000});
      return json(200,{nonce,expiresInSeconds:120,provider:config.provider,model:config.model,evidence:fact,consent:'One optional provider request may cost money and sends these public USDA facts to the configured provider. No automatic retry.'});
    }
    if(!exact(obj,['nonce','confirmed'])||typeof obj.nonce!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(obj.nonce)||obj.confirmed!==true)return err(400,'Explicit confirmation required');
    const p=pending.get(obj.nonce);if(!p)return err(409,'Preparation expired or already used');pending.delete(obj.nonce);
    attempts=attempts.filter(x=>x>t-86400000);
    if(busy||attempts.length>=10||attempts.some(x=>x>t-60000))return err(429,'Local call limit reached');
    busy=true;attempts.push(t);
    try{const result=await callProvider(config,p.fact);const chosen=selected({selectedIds:result});return json(200,{label:'AI-selected highlights; values from USDA',evidence:p.fact,selectedFacts:chosen.map(id=>p.fact.facts.find(x=>x.id===id))});}
    catch{return err(502,'Provider request failed or returned invalid highlights');}finally{busy=false;}
  }
  return {handle,preflight,err,host,origin};
}
