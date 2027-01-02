import {evidenceCSV,safeCSVCell} from './evidence-csv.js';
import {createPriceRefresh} from './price-refresh-adapter.js';
import {parseGap} from './gap.js';
import {recordCoverage,autoRefreshPlan} from './history.js';
import {mountWorldMap,countryName} from './world-map.js';
import {compactCropInsight} from './map-insights.js';
import {mountAdmin1Explorer} from './admin1-explorer.js';
import {parseSubregions} from './subregion.js';
const $=id=>document.getElementById(id);
const node=(tag,text,cls)=>{let n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const state={geo:'IN',mode:'live',data:null,catalog:null,serial:0,compareSerial:0,loading:false,timer:null,foodSerial:0,foodKey:null,priceKey:null,requestKey:null};
const HISTORY_KEY='trendatlas.coverage.v1';let history={};try{const stored=JSON.parse(localStorage.getItem(HISTORY_KEY)||'{}');if(stored&&typeof stored==='object'&&!Array.isArray(stored))history=stored}catch{}
const api=(path,params={},options={})=>fetch('./api/v1/'+path+'?'+new URLSearchParams(params),options).then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.json()});
const consumerCatalog=()=>state.catalog?.consumerCountries??state.catalog?.countries??{};
const formats=new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:1});
function addOption(el,value,text){let option=node('option',text);option.value=value;el.append(option)}
function selected(){return state.data?.rows.filter(r=>{let cutoff=$('window').value==='all'||state.mode==='demo'?0:Date.now()-3600000*Number($('window').value);return ($('category').value==='all'||r.categories.includes($('category').value))&&r.title.toLowerCase().includes($('search').value.toLowerCase())&&Date.parse(r.observedAt)>=cutoff})??[]}
function mapFeedView(data,phase='ready'){
 const title=$('mapFeedCountry'),status=$('mapFeedStatus'),items=$('mapFeedItems');if(!title||!status||!items)return;
 title.textContent=(consumerCatalog()[state.geo]?.[0]??state.geo)+' · '+(state.mode==='live'?'public feed':'synthetic demo');
 items.replaceChildren();
 if(phase==='loading'){status.textContent='Checking selected feed; no new source receipt yet.';if(!data)return}
 if(!data){if(phase!=='loading')status.textContent='Selected source unavailable. No substitute topics.';return}
 const receipt=data.sources?.find(s=>s.id==='google');
 if(data.mode==='demo')status.textContent='Synthetic demo, fictional example topics.';
 else if(receipt?.retrievedAt&&receipt.status!=='unavailable')status.textContent=(phase==='loading'?'Checking; prior receipt: ':'Source receipt: ')+receipt.retrievedAt;
 else{status.textContent='Consumer source unavailable. No substitute topics.';return}
 const rows=(data.rows??[]).slice().sort((a,b)=>Date.parse(b.observedAt)-Date.parse(a.observedAt)).slice(0,3);
 if(!rows.length){items.append(node('li','No topics in this provider sample.'));return}
 for(const r of rows){const li=node('li');li.append(node('strong',r.title),node('small',r.observedAt??'Date not supplied'));items.append(li)}
}
function display(){const {data,catalog}=state;if(!data||!catalog)return;const rows=selected(),searchAvailable=data.mode==='demo'||data.sources.some(s=>s.id==='google'&&s.status!=='unavailable');$('marketTitle').textContent=consumerCatalog()[state.geo][0]+' · consumer interests';$('termCount').textContent=searchAvailable?String(rows.length):'Unavailable';$('sourceCount').textContent=data.mode==='demo'?'DEMO':data.sources.filter(s=>s.status==='retrieved'||s.status==='older observations').length+'/'+data.sources.length;$('tradeValue').textContent=data.trade?'$'+formats.format(data.trade.value):'N/A';$('tradeYear').textContent=data.trade?data.trade.year+' · all goods, '+(data.mode==='demo'?'synthetic':'USD'):Object.hasOwn(catalog.countries,state.geo)?'No verified observation':'Live annual context not configured; see WDI';$('rows').replaceChildren();for(const r of rows){let tr=node('tr');[r.title,r.categories.map(c=>catalog.categories[c]).join(', '),r.traffic??'Not supplied',r.observedAt.replace('T',' ').replace('.000Z','Z')].forEach(t=>tr.append(node('td',t)));$('rows').append(tr)}if(!rows.length){let tr=node('tr'),td=node('td',searchAvailable?'No matching consumer topics in the current source sample. This is not zero demand.':'Consumer search source unavailable. No demand estimate.');td.colSpan=4;tr.append(td);$('rows').append(tr)}$('categoryBars').replaceChildren();if(searchAvailable)for(const [k,c] of Object.entries(catalog.categories)){let count=rows.filter(r=>r.categories.includes(k)).length,bar=node('div',undefined,'bar'),track=node('div',undefined,'track'),fill=node('i');fill.style.width=(rows.length?count/rows.length*100:0)+'%';track.append(fill);bar.append(node('span',c),track,node('span',String(count)));$('categoryBars').append(bar)}$('sources').replaceChildren();for(const s of data.sources){let block=node('div',undefined,'source'),a=node('a',s.id==='google'?'Google Trends RSS':'World Bank Indicators');a.href=s.url;a.rel='noopener';a.target='_blank';let tag=node('span',s.status,'tag '+(s.status==='unavailable'?'unavailable':''));block.append(a,node('br'),tag,node('p',s.note),node('p',s.retrievedAt?'Retrieved: '+s.retrievedAt:'Not fetched'));$('sources').append(block)}}
function displayHistory(){const rows=Array.isArray(history[state.geo])?history[state.geo].filter(r=>r&&Number.isFinite(Date.parse(r.at))&&Number.isInteger(r.count)&&r.count>=0).slice(-20):[];$('history').replaceChildren();if(!rows.length){$('history').textContent='No successful live search-feed snapshots recorded for this country.';return}const bars=node('div',undefined,'historybars'),max=Math.max(1,...rows.map(r=>r.count));for(const r of rows){const line=node('div',undefined,'bar'),track=node('div',undefined,'track'),fill=node('i');fill.style.width=r.count/max*100+'%';track.append(fill);line.append(node('span',r.at.slice(0,16).replace('T',' ')+' UTC'),track,node('span',String(r.count)));bars.append(line)}$('history').append(bars)}
function schedule(){clearTimeout(state.timer);state.timer=null;const next=autoRefreshPlan({enabled:$('auto').checked,mode:state.mode,visible:document.visibilityState==='visible',online:navigator.onLine,loading:state.loading});$('auto').disabled=state.mode!=='live';$('nextRefresh').textContent=next?'Next dashboard check: '+new Date(next).toLocaleTimeString():state.loading?'Loading source snapshot…':$('auto').checked&&state.mode==='live'?(!navigator.onLine?'Paused while offline':'Paused while tab is hidden'):'Automatic updates off';if(next!==null)state.timer=setTimeout(()=>{state.timer=null;load()},Math.max(0,next-Date.now()))}
let worldMap=null,regionalMap=null,mapCode='IN',consumerAbort=null,mapCropData=null;
$('admin1Disclosure').addEventListener('toggle',()=>{if(!$('admin1Disclosure').open)return;if(!regionalMap)regionalMap=mountAdmin1Explorer({root:$('admin1Root'),initialCountry:mapCode});});
function marketChosen(geo,{syncMap=true}={}){
 if(!Object.hasOwn(consumerCatalog(),geo))return;
 if(syncMap)worldMap?.selectCountry(geo,{notify:false});
 if(geo===state.geo)return;
 state.geo=geo;countryGrid();load();
}
function countryGrid(){
 const filter=$('regionFilter').value||'all',markets=Object.entries(consumerCatalog()).filter(([,v])=>filter==='all'||v[2]===filter).map(([code,v])=>({code,name:v[0]}));
 $('marketSelect').replaceChildren();
 if(!markets.some(m=>m.code===state.geo))addOption($('marketSelect'),state.geo,consumerCatalog()[state.geo][0]+' (selected, outside filter)');
 for(const m of markets)addOption($('marketSelect'),m.code,m.name);
 $('marketSelect').value=state.geo;
 const meta=state.catalog.consumerCoverage?.areas?.[state.geo];$('marketBrief').textContent=consumerCatalog()[state.geo][0]+' · consumer feed selected'+(meta?.feedVerification==='sample-verified'?' · anonymous RSS sampled '+meta.sample.retrievedAt:meta?.existingConfigured?' · prior configured feed':' · selector-listed; endpoint not sampled in audit');
}
function syncSelect(id,value,reset){
 const el=$(id);if(el.value===value)return false;el.value=value;reset();return true;
}
function renderMapQuickLinks(d){
 const {code,name}=d,catalog=state.catalog,wrap=$('mapQuickLinks');wrap.replaceChildren();
 const links=[['Research evidence','evidencePanel',Object.hasOwn(catalog.evidence?.countries??{},code)],['Consumer feed','consumerPanel',Object.hasOwn(consumerCatalog(),code)],['Annual economy context','wdiPanel',Object.hasOwn(catalog.wdi?.areas??{},code)],['Local retail prices','pricePanel',Object.hasOwn(catalog.marketPrices?.markets??{},code)],['WFP historical prices','wfpPanel',Object.hasOwn(catalog.wfp?.countries??{},code)],['Annual crop production','productionPanel',Object.hasOwn(catalog.production?.countries??{},code)],['India mandi CSV explorer','mandiPanel',code==='IN'],['UK grain imports','ukImportsPanel',catalog.ukImports?.country===code],['Monthly grain imports','monthlyImportsPanel',Object.hasOwn(catalog.monthlyImports?.countries??{},code)],['FAO food balances','fbsPanel',Object.hasOwn(catalog.fbs?.countries??{},code)],['USDA grain balances','wasdePanel',Object.hasOwn(catalog.wasde?.countries??{},code)]];
 for(const [label,id,has] of links){if(!has)continue;const a=node('a',label);a.href='#'+id;a.setAttribute('aria-label',name+' — '+label);wrap.append(a)}
 if(!wrap.childNodes.length)wrap.append(node('span','No configured data panel for this area.'));
}
function mapChosen(d){
 const {code,name}=d,catalog=state.catalog,changed=mapCode!==code;
 mapCode=code;$('inlineFullMapLink').href='/map?'+new URLSearchParams({country:code,view:'map-only'});$('admin1Summary').textContent='Explore '+name+' state / province reference (41-country pilot)';
 if(changed&&regionalMap&&$('admin1Disclosure').open)regionalMap.setCountry(code);
 else if(changed&&regionalMap){regionalMap.destroy();regionalMap=null;}
 const covered=Object.hasOwn(catalog.evidence?.countries??{},code),consumer=Object.hasOwn(consumerCatalog(),code);
 const selected=[];
 if(covered){syncSelect('evidenceCountry',code,resetEvidence);selected.push('research country')}
 if(consumer){marketChosen(code,{syncMap:false});selected.push('consumer feed')}
 if(Object.hasOwn(catalog.wdi?.areas??{},code)){syncSelect('wdiCountry',code,resetWDI);selected.push('annual WDI context')}
 if(Object.hasOwn(catalog.marketPrices?.markets??{},code)){syncSelect('priceCountry',code,setPriceCountry);selected.push('FEWS price country')}
 if(Object.hasOwn(catalog.wfp?.countries??{},code)){syncSelect('wfpCountry',code,()=>{resetFrozenProducts('wfpCountry','wfpProduct',catalog.wfp);resetWFP()});selected.push('WFP country')}
 if(Object.hasOwn(catalog.production?.countries??{},code)){syncSelect('productionCountry',code,resetProduction);selected.push('production country')}
 if(Object.hasOwn(catalog.monthlyImports?.countries??{},code)){const sel=$('monthlyImportCountry');if(sel&&Array.from(sel.options).some(o=>o.value===code))syncSelect('monthlyImportCountry',code,()=>sel.dispatchEvent(new Event('change')));selected.push('Eurostat monthly imports')}
 if(Object.hasOwn(catalog.fbs?.countries??{},code)){syncSelect('fbsCountry',code,()=>{resetFrozenProducts('fbsCountry','fbsProduct',catalog.fbs);resetFBS()});selected.push('FAOSTAT food-balance country')}
 if(Object.hasOwn(catalog.wasde?.countries??{},code)){syncSelect('wasdeCountry',code,()=>{resetFrozenProducts('wasdeCountry','wasdeProduct',catalog.wasde);resetWASDE()});selected.push('WASDE country')}
 $('mapSelectionNotice').textContent=selected.length?name+' selected. Available panels: '+selected.join(', ')+'. Other panels retain their labeled selections. Explicit evidence requests still required.':name+' selected. No configured evidence sources; no market request sent for this area. The independent panels below retain their labeled country selections. This is not zero demand.';
 renderMapQuickLinks(d);
}
$('regionFilter').onchange=countryGrid;$('marketSelect').onchange=()=>{
 const code=$('marketSelect').value;
 worldMap?.selectCountry(code,{notify:true});
};
function consumerBusy(busy){
 for(const key of ['consumerOverview','consumerPanel'])$(key).setAttribute('aria-busy',String(busy));
 for(const key of ['refresh','csv','json','compareBtn'])$(key).disabled=busy||(key!=='refresh'&&!state.data);
 $('live').setAttribute('aria-pressed',String(state.mode==='live'));$('demo').setAttribute('aria-pressed',String(state.mode==='demo'));
}
function emptyTable(message){const tr=node('tr'),td=node('td',message);td.colSpan=4;tr.append(td);$('rows').replaceChildren(tr)}
async function load(){
 if(!state.catalog)return;
 const key=state.mode+':'+state.geo,sameSelection=state.requestKey===key;if(sameSelection&&state.loading)return;
 const prior=sameSelection?state.data:null;state.requestKey=key;
 resetPrices();
 consumerAbort?.abort();const controller=new AbortController();consumerAbort=controller;
 const timeout=setTimeout(()=>controller.abort(),20000),id=++state.serial,geo=state.geo,mode=state.mode,label=consumerCatalog()[geo][0];
 const foodKey=mode+':'+geo,hasLiveContext=Object.hasOwn(state.catalog.countries,geo);
 if(foodKey!==state.foodKey){state.foodKey=foodKey;state.foodSerial++;$('foodBtn').disabled=mode!=='live'||!hasLiveContext;$('foodContext').textContent=mode!=='live'?'Demo mode: no synthetic food insecurity or hunger data.':hasLiveContext?'Load independent annual food-security evidence for '+label+' ('+geo+').':'No configured live annual context for '+label+'. See independent annual WDI snapshot if available.'}
 state.loading=true;state.data=prior;consumerBusy(true);schedule();displayHistory();mapFeedView(prior,'loading');
 if(!sameSelection){state.compareSerial++;$('comparison').textContent='Select compare to load the second feed.';$('lastConsumerCheck').textContent='No completed check for this selection';}
 $('modeTag').textContent=mode==='demo'?'DEMO · Synthetic':'LIVE REQUEST · Loading';
 $('window').disabled=mode==='demo';$('notice').textContent=prior?'Checking selected feed. Previous source receipt remains displayed until check completes.':'Loading '+label+' · '+mode+'…';
 if(!prior){
 $('overviewTitle').textContent=label+' · consumer feed';$('overviewAge').textContent=mode==='demo'?'Synthetic example, not observations':'Awaiting public sources';
 $('marketTitle').textContent=label+' · consumer interests';
 $('lastRetrieved').textContent='Awaiting successful source retrieval for '+label;
 emptyTable('Loading selected feed…');$('categoryBars').replaceChildren();$('sources').textContent='Waiting for selected source response.';
 for(const k of ['termCount','sourceCount','tradeValue'])$(k).textContent='—';$('tradeYear').textContent='Awaiting source';
 }
 try{
  const d=await api('snapshot',{country:geo,mode},{signal:controller.signal});
  if(id!==state.serial)return;
  if(d.country!==geo||d.mode!==mode||!Array.isArray(d.rows)||!Array.isArray(d.sources))throw Error('Mismatched source snapshot');
  state.data=d;
  if(mode==='live'){
   const good=d.sources.filter(s=>s.status!=='unavailable'&&s.retrievedAt);
   $('lastRetrieved').textContent=good.length?'Successful source retrieval: '+good.map(s=>s.id+' '+s.retrievedAt).join(' · '):'No successful live retrieval';
   $('overviewAge').textContent=good.length?good.length+'/'+d.sources.length+' sources retrieved · see source dates':'No successful source retrieval';
   $('modeTag').textContent=good.length===d.sources.length&&good.length?'LIVE · Source-backed':good.length?'LIVE · Partial retrieval':'LIVE · Unavailable';
   $('notice').textContent=good.length===d.sources.length&&good.length?'Dashboard check completed. Source receipts may be cached; check publisher dates and per-source scope.':good.length?'Some sources unavailable. Retrieved observations remain separate.':'Selected live sources unavailable. No synthetic fallback.';
   history=recordCoverage(history,d);try{localStorage.setItem(HISTORY_KEY,JSON.stringify(history))}catch{}displayHistory();
  }else{$('lastRetrieved').textContent='Synthetic demo: no successful live source retrieval';$('notice').textContent='Synthetic demo. All example terms and figures are fictional.'}
  display();mapFeedView(d);
 }catch{
  if(id===state.serial){
   state.data=null;mapFeedView(null);
   $('notice').textContent='Selected '+label+' request unavailable. No fallback figures shown.';$('lastRetrieved').textContent='No successful live retrieval';
   $('overviewAge').textContent='Request unavailable';$('modeTag').textContent=mode==='live'?'LIVE · Unavailable':'DEMO · Unavailable';
   emptyTable('Selected source request unavailable. No demand estimate.');$('sources').textContent='No source response; use Refresh to retry.';
   $('termCount').textContent='Unavailable';$('sourceCount').textContent='Unavailable';$('tradeValue').textContent='N/A';$('tradeYear').textContent='No verified observation';
  }
 }finally{clearTimeout(timeout);if(id===state.serial){state.loading=false;$('lastConsumerCheck').textContent=mode==='live'?'Last dashboard check (UTC): '+new Date().toISOString():'Demo only; no source check';consumerBusy(false);schedule()}}
}

// A requested research bundle is independent from the map/demo selection.
let evidenceSerial=0,evidenceResult=null;
const statusLabel=status=>({not_covered:'Not covered',unavailable:'Unavailable',no_matches:'No keyword matches',no_records:'No eligible records',no_official_records:'No official figures',older_observations:'Older observations',older_observation:'Older observation',older_than_collection_interval:'Older than collection interval',older_than_snapshot_threshold:'Older than snapshot threshold',projection:'Projection',estimate:'Estimate',estimated:'Source estimate',official:'Source official',withheld_imputed:'Imputed quantity withheld',withheld_negative_source_quantity:'Negative source quantity withheld',missing_source:'Source missing',withheld_external:'External quantity withheld',unflagged:'Unflagged (not final)',historical_reported:'Historical observation',withheld_non_official:'Nonofficial quantity withheld',source_missing:'Source missing',not_in_source:'No source row',no_traffic_reported:'No traffic bucket reported',reported:'Reported',retrieved:'Retrieved',partial:'Partially available'}[status]??status.replaceAll('_',' '));
function resetEvidence(){
 evidenceSerial++;evidenceResult=null;$('evidenceContext').setAttribute('aria-busy','false');
 $('evidenceBtn').disabled=!state.catalog?.evidence;$('evidenceCSV').disabled=true;$('evidenceJSON').disabled=true;
 $('evidenceContext').textContent='Select a country and commodity to assemble independent source-backed evidence.';
}
$('evidenceCountry').onchange=resetEvidence;$('evidenceCommodity').onchange=resetEvidence;
function evidenceLink(label,url){
 const a=node('a',label);a.href=url.startsWith('/api/')?'.'+url:url;a.rel='noopener';a.target='_blank';return a;
}
function renderEvidence(data){
 const box=$('evidenceContext');box.replaceChildren(node('p',data.countryLabel+' · '+data.commodityLabel+' · evidence assembled '+data.assembledAt,'pricecaption'),node('p',data.scope,'note'));
 const grid=node('div',undefined,'evidencegrid');
 for(const section of data.sections){
  const card=node('article',undefined,'evidencecard'),status=node('span',statusLabel(section.status),'tag '+(['unavailable','not_covered','no_matches','no_records','no_official_records','older_observations','partial'].includes(section.status)?'unavailable':''));
  card.append(node('h3',section.label),status,node('p',section.scope,'note'),node('p',section.note,'note'));
  if(section.accessedAt)card.append(node('p','Source accessed: '+section.accessedAt,'note'));
  const links=node('div',undefined,'evidencelinks');if(section.sourceUrl)links.append(evidenceLink('Source',section.sourceUrl));if(section.detailUrl)links.append(evidenceLink('Full source evidence',section.detailUrl));card.append(links);
  if(section.records.length){
   const disclosure=node('details',undefined,'evidencedetails');disclosure.append(node('summary','Inspect '+section.records.length+' observation '+(section.records.length===1?'row':'rows')));
   const wrap=node('div',undefined,'tablewrap'),table=node('table'),thead=node('thead'),tr=node('tr'),body=node('tbody');
   table.setAttribute('aria-label',section.label+' evidence rows');
   for(const title of ['Observation / geography','Original value / unit','Reference / source access','Availability / provenance']){const th=node('th',title);th.scope='col';tr.append(th)}thead.append(tr);table.append(thead,body);
   for(const row of section.records){
    const item=node('td'),value=node('td'),ref=node('td'),prov=node('td'),r=node('tr');
    item.append(node('strong',row.label),node('small',row.geography,'pricedetail'),node('small',row.commodityScope,'pricedetail'));if(row.marketId)item.append(node('small',row.marketId+' · '+row.productCode+' · '+row.productOrigin,'pricedetail'));
    const amount=row.sourceValue!==null&&row.sourceValue!==undefined?row.sourceValue:typeof row.value==='number'?new Intl.NumberFormat('en-US',{maximumFractionDigits:6}).format(row.value):row.value??'Unavailable';
    value.append(node('strong',amount),node('small',row.unit??'No unit','pricedetail'));
    ref.append(node('strong',row.referencePeriod??'No reference period'),node('small',row.accessedAt?'Accessed '+row.accessedAt:'Not retrieved','pricedetail'));
    if(row.referenceAgeDays!==null)ref.append(node('small',row.referenceAgeDays+' days since reference','pricedetail'));if(row.sourceRevisionDate)ref.append(node('small','Release '+row.sourceRevisionDate,'pricedetail'));
    prov.append(node('strong',statusLabel(row.status)),node('small',row.note,'pricedetail'));if(row.flag)prov.append(node('small','Source flag '+row.flag,'pricedetail'));
    if(row.sourceUrl)prov.append(evidenceLink(row.source,row.sourceUrl));else prov.append(node('small',row.source,'pricedetail'));if(row.sourceDocument)prov.append(node('small',row.sourceDocument,'pricedetail'));if(row.license)prov.append(node('small',row.license,'pricedetail'));if(row.termsUrl)prov.append(evidenceLink('Reuse terms',row.termsUrl));
    r.append(item,value,ref,prov);body.append(r)
   }
   wrap.append(table);disclosure.append(wrap);card.append(disclosure);
  }else card.append(node('p','No observation rows; source status is retained in exports.','note'));
  grid.append(card);
 }
 box.append(grid);
}
$('evidenceBtn').onclick=async()=>{
 const id=++evidenceSerial,country=$('evidenceCountry').value,commodity=$('evidenceCommodity').value;
 evidenceResult=null;$('evidenceContext').setAttribute('aria-busy','true');$('evidenceBtn').disabled=true;$('evidenceCSV').disabled=true;$('evidenceJSON').disabled=true;
 $('evidenceContext').textContent='Assembling source-backed evidence; independent sources may be unavailable…';
 try{
  const data=await api('evidence',{country,commodity});if(id!==evidenceSerial)return;if(data.country!==country||data.commodity!==commodity||!Array.isArray(data.sections))throw Error('Mismatched research response');
  evidenceResult=data;renderEvidence(data);$('evidenceCSV').disabled=false;$('evidenceJSON').disabled=false;
 }catch{if(id===evidenceSerial)$('evidenceContext').textContent='Evidence request unavailable. No substitute figures.'}
 finally{if(id===evidenceSerial){$('evidenceBtn').disabled=false;$('evidenceContext').setAttribute('aria-busy','false')}}
};
$('evidenceCSV').onclick=()=>{if(evidenceResult)download(evidenceCSV(evidenceResult),'text/csv','trendatlas-evidence-'+evidenceResult.country+'-'+evidenceResult.commodity+'.csv')};
$('evidenceJSON').onclick=()=>{if(evidenceResult)download(JSON.stringify(evidenceResult,null,2),'application/json','trendatlas-evidence-'+evidenceResult.country+'-'+evidenceResult.commodity+'.json')};

// Distinct fixed annual country/economy context; never participates in live polling.
let wdiSerial=0;
function resetWDI(){
 wdiSerial++;const c=state.catalog?.wdi,a=c?.areas[$('wdiCountry').value];
 $('wdiContext').setAttribute('aria-busy','false');$('wdiBtn').disabled=!a;
 $('wdiContext').textContent=a?a.name+' · '+a.reported+' of 3 reported indicators · source revision '+c.revisionDate+' · acquired '+c.sourceAccessDate+'. '+a.codeNote:'No configured WDI country/economy snapshot.';
}
$('wdiCountry').onchange=resetWDI;
$('wdiBtn').onclick=async()=>{
 const id=++wdiSerial,country=$('wdiCountry').value,box=$('wdiContext');$('wdiBtn').disabled=true;box.setAttribute('aria-busy','true');box.textContent='Loading included annual context…';
 try{
  const d=await api('wdi-context',{country});if(id!==wdiSerial)return;
  if(d.country!==country||!Array.isArray(d.rows)||d.rows.length!==3)throw Error('Mismatched WDI snapshot');
  box.replaceChildren(node('p',d.countryLabel+' ('+country+') · '+d.region,'pricecaption'),node('p',d.codeNote,'note'),node('p','Frozen World Bank revision '+d.source.revisionDate+' · acquired '+d.source.sourceAccessDate,'note'));
  const wrap=node('div',undefined,'tablewrap'),table=node('table'),head=node('thead'),tr=node('tr'),body=node('tbody');wrap.tabIndex=0;wrap.setAttribute('aria-label','Scrollable annual economy indicators');
  for(const title of ['Annual indicator','Original reported value / unit','Reference year','Source and interpretation']){const th=node('th',title);th.scope='col';tr.append(th)}head.append(tr);table.append(head,body);
  for(const r of d.rows){
   const row=node('tr'),indicator=node('td'),value=node('td'),ref=node('td'),source=node('td');
   indicator.append(node('strong',r.label),node('small',r.id,'pricedetail'));
   value.append(node('strong',r.status==='reported'?new Intl.NumberFormat('en-US',{maximumFractionDigits:10}).format(r.value):'Unavailable'),node('small',r.unit,'pricedetail'));
   ref.append(node('strong',r.referenceYear===null?'Not reported':String(r.referenceYear)),node('small',r.status==='reported'?'Historical reported observation':'No source observation; not zero','pricedetail'));
   source.append(evidenceLink(r.provider,r.sourceUrl),node('p',r.scope,'note'),node('small',r.attribution,'pricedetail'),evidenceLink('Indicator methodology',r.metadataUrl));
   if(r.providerTermsUrl)source.append(node('br'),evidenceLink('Provider terms',r.providerTermsUrl));
   row.append(indicator,value,ref,source);body.append(row);
  }
  wrap.append(table);box.append(wrap,node('p',d.scope,'note'),evidenceLink('View full JSON evidence','/api/v1/wdi-context?'+new URLSearchParams({country})));
 }catch{if(id===wdiSerial)box.textContent='Included WDI snapshot unavailable. No substitute values.'}
 finally{if(id===wdiSerial){$('wdiBtn').disabled=false;box.setAttribute('aria-busy','false')}}
};
// Each history contains observations for only one market/product/package/source
// series. The plot shows points at actual dates (no lines or extrapolation).
function renderPriceHistory(row,window){
 const cell=node('td'),details=node('details',undefined,'pricehistory');
 const points=row.observations??[];
 details.append(node('summary',points.length+' reported '+(points.length===1?'date':'dates')));
 if(points.length>1){
  const svgTag=tag=>document.createElementNS('http://www.w3.org/2000/svg',tag);
  const svg=svgTag('svg');svg.setAttribute('viewBox','0 0 210 80');svg.setAttribute('aria-hidden','true');
  const lo=Math.min(...points.map(p=>p.price)),hi=Math.max(...points.map(p=>p.price));
  const start=Date.parse(window.from),end=Date.parse(window.through);
  for(const p of points){
   const dot=svgTag('circle');
   dot.setAttribute('cx',String(5+200*(Date.parse(p.date)-start)/(end-start)));
   dot.setAttribute('cy',String(hi===lo?40:5+70*(1-(p.price-lo)/(hi-lo))));
   dot.setAttribute('r','3');dot.setAttribute('fill','currentColor');svg.append(dot);
  }
  details.append(node('small',String(lo)+'–'+String(hi)+' '+row.currency+' per '+row.packageUnit,'pricedetail'),svg,node('small',window.from+' to '+window.through+' · reported points only','pricedetail'));
 }
 const list=node('ol');
 for(const p of points){
  let value=p.date+' · '+(p.sourcePrice??p.price)+' '+row.currency+' / '+row.packageUnit;
  if(p.market!==row.market||p.region!==row.region)value+=' · '+p.market+' / '+(p.region??'Region unavailable');
  list.append(node('li',value));
 }
 details.append(list);
 if(row.conflictingDates?.length)details.append(node('small','Conflicting dates excluded: '+row.conflictingDates.join(', '),'pricedetail'));
 details.append(node('small',points.length===1?'Only one reported date; no change can be assessed.':'Missing dates are not estimated.','pricedetail'));
 cell.append(details);return cell;
}

// Explicit opt-in: the price module never runs on background search refresh.
function selectedPriceMarket(){return state.catalog?.marketPrices?.markets[$('priceCountry').value]}
function priceSupported(){return selectedPriceMarket()?.products.includes($('priceProduct').value)??false}
function setPriceCountry(){
 const previous=$('priceProduct').value,market=selectedPriceMarket();
 $('priceProduct').replaceChildren();
 for(const p of market?.products??[])addOption($('priceProduct'),p,state.catalog.marketPrices.products[p]);
 if(market?.products.includes(previous))$('priceProduct').value=previous;
 resetPrices(true);
}
$('priceCountry').onchange=setPriceCountry;
const priceController=createPriceRefresh({getCatalog:()=>state.catalog,onState:renderPriceRefresh});
let renderedPricePayload=null;
function resetPrices(force=false){
 const key=state.mode+':'+$('priceCountry').value+':'+$('priceProduct').value;
 if(!force&&key===state.priceKey)return;
 state.priceKey=key;renderedPricePayload=null;
 $('priceProduct').disabled=!priceSupported();
 priceController.select({country:$('priceCountry').value,product:$('priceProduct').value,mode:state.mode});
}
function updatePriceEnvironment(){priceController.setEnvironment({isVisible:document.visibilityState==='visible',isOnline:navigator.onLine})}
document.addEventListener('visibilitychange',updatePriceEnvironment);
window.addEventListener('online',updatePriceEnvironment);window.addEventListener('offline',updatePriceEnvironment);
$('priceProduct').onchange=()=>resetPrices(true);
$('priceBtn').onclick=()=>priceController.refresh();
$('priceAuto').onchange=()=>priceController.setAuto($('priceAuto').checked);
const dateTime=value=>value===null?'Not available':new Date(value).toISOString();
function renderPriceRefresh(view){
 const {status,pending,payload,lastCheckedAt,sourceRetrievedAt,observationAt,stale,nextEligibleAt}=view;
 const supported=priceSupported()&&state.mode==='live'&&status!=='unsupported';
 $('priceAuto').disabled=!supported;
 $('priceBtn').disabled=!supported||pending||status==='hidden'||status==='offline';
 $('priceBtn').textContent=pending?'Checking…':'Refresh market prices';
 const messages={pending:'Checking selected price source…',ready:payload?.status==='no_records'?'No eligible observations returned.':'Latest available reported snapshot.',idle:'Ready to check the selected source.',unsupported:state.mode!=='live'?'Switch to live mode to request prices.':'No verified coverage for this selection.',offline:'Paused while offline.',hidden:'Paused while tab is hidden.',error:view.error?.message??'Price source unavailable.',stopped:'Stopped.'};
 const next=nextEligibleAt!==null&&nextEligibleAt>Date.now()?' Next eligible request: '+dateTime(nextEligibleAt)+'.':'';
 $('priceStatus').textContent=(messages[status]??status)+(status==='error'&&payload?' Previous snapshot retained; not a new observation.':'')+(stale?' Latest observation exceeds the collection freshness threshold.':'')+next;
 $('priceTimes').textContent='Last completed check (UTC): '+dateTime(lastCheckedAt)+' · Source retrieved (UTC): '+dateTime(sourceRetrievedAt)+' · Latest observation: '+(observationAt===null?'Not available':new Date(observationAt).toISOString().slice(0,10));
 if(payload&&payload!==renderedPricePayload){renderPriceResponse(payload,view.selection.country,view.selection.product);renderedPricePayload=payload}
 else if(!payload){renderedPricePayload=null;$('priceContext').textContent=status==='unsupported'?messages.unsupported:status==='pending'?'Retrieving reported market prices…':status==='error'?'No previous snapshot available. No substitute data.':'Select a supported live market and refresh to view its reported prices.'}
}
function renderPriceResponse(d,geo,product){
  const box=$('priceContext');box.replaceChildren();
  const context=state.catalog.marketPrices.markets[geo].name+' · '+state.catalog.marketPrices.products[product]+' · '+d.window.from+' to '+d.window.through;
  box.append(node('p',context,'pricecaption'));
  if(d.source){
   const a=node('a','Source dataset');a.href=d.source.dataset;a.rel='noopener';a.target='_blank';
   const line=node('p',undefined,'note');line.append(node('span',d.source.provider+' · '+d.source.collectionFrequency+' collection · '+d.source.license+' · '),a,node('span',' · '+(d.retrievedAt?'Accessed '+d.retrievedAt:'Not retrieved')));
   box.append(line);
  }
  if(d.status!=='retrieved'){
   box.append(node('p',d.status==='no_records'?'No eligible price observations were returned within this window. No substitute data.':d.status==='not_covered'?'This market and product combination is outside the verified price pilot.':'Price source unavailable. No substitute data.'));
   if(d.receivedRows)box.append(node('p',String(d.receivedRows)+' source records returned; '+d.rejectedRows+' rejected and '+d.conflictingSeries+' conflicting latest series excluded; '+d.conflictingObservations+' conflicting dates across series.','note'));
   return;
  }
  const stats=node('p',d.rows.length+' latest price series shown'+(d.truncated?' (limited to '+d.rows.length+' of '+d.eligibleSeries+')':'')+' · '+d.receivedRows+' source records · '+d.rejectedRows+' rejected · '+d.conflictingSeries+' conflicting latest series excluded; '+d.conflictingObservations+' conflicting dates across series.','note');
  box.append(stats);
  const table=node('table');table.setAttribute('aria-label','Latest selected retail market prices');
  const thead=node('thead'),head=node('tr'),tbody=node('tbody');
  for(const title of ['Market / region','Reported product','Package price','Observed date','Product origin','Reported history']){const th=node('th',title);th.scope='col';head.append(th)}
  thead.append(head);table.append(thead,tbody);
  for(const row of d.rows){
   const tr=node('tr'),place=node('td'),item=node('td'),amount=node('td');
   place.append(node('strong',row.market),node('small',(row.region??'Region unavailable')+' · '+row.marketId,'pricedetail'));
   item.append(node('span',row.product),node('small',row.productCode,'pricedetail'));
   amount.append(node('strong',String(row.price)+' '+row.currency),node('small','per '+row.packageUnit,'pricedetail'));
   tr.append(place,item,amount,node('td',row.observationDate),node('td',row.productSource),renderPriceHistory(row,d.window));tbody.append(tr);
  }
  box.append(table);
  const csvLink=node('a','View full JSON evidence');csvLink.href='./api/v1/market-prices?'+new URLSearchParams({country:geo,product});csvLink.rel='noopener';csvLink.target='_blank';
  box.append(node('p',d.scope,'note'),csvLink);
}

// Independent frozen source panels: no external refresh and no shared price/quantity conversions.
let wfpSerial=0,wasdeSerial=0;
function resetFrozenProducts(countryId,productId,catalog){
 const prior=$(productId).value,market=catalog?.countries[$(countryId).value];$(productId).replaceChildren();
 for(const p of market?.products??[])addOption($(productId),p,catalog.products[p]);
 if(market?.products.includes(prior))$(productId).value=prior;
}
let fbsSerial=0;
function resetFBS(){
 fbsSerial++;const c=state.catalog?.fbs;$('fbsBtn').disabled=!c?.countries[$('fbsCountry').value]?.products.includes($('fbsProduct').value);
 $('fbsContext').setAttribute('aria-busy','false');
 $('fbsContext').textContent=c?'Historical calendar years '+c.years.join(', ')+' · source revision '+c.revisionDate+' · acquired '+c.sourceAccessDate+'. Select a broad product group. No live update.':'FBS catalog unavailable.';
}
$('fbsCountry').onchange=()=>{resetFrozenProducts('fbsCountry','fbsProduct',state.catalog.fbs);resetFBS()};$('fbsProduct').onchange=resetFBS;
$('fbsBtn').onclick=async()=>{
 const id=++fbsSerial,country=$('fbsCountry').value,product=$('fbsProduct').value,box=$('fbsContext');$('fbsBtn').disabled=true;box.setAttribute('aria-busy','true');box.textContent='Loading the included food-balance snapshot…';
 try{
  const d=await api('food-balances',{country,product});if(id!==fbsSerial)return;
  if(d.country!==country||d.product!==product||!Array.isArray(d.rows))throw Error('Mismatched food balance response');
  box.replaceChildren(node('p',d.countryLabel+' · '+d.productLabel,'pricecaption'),node('p',d.estimates+' source estimates · '+d.official+' official values · '+(d.rows.length-d.estimates-d.official)+' quantities withheld or absent. National calendar-year primary-product equivalents, thousand tonnes (1000 t).','note'),node('p',d.scope,'note'),node('p',d.source.attribution,'note'),node('p','Source revision '+d.source.edition.slice(0,10)+' · acquired '+d.source.retrievedAt,'note'),evidenceLink('Source catalogue',d.source.catalogUrl),node('span',' · '),evidenceLink('Methodology',d.source.methodologyUrl),node('span',' · '),evidenceLink('Reuse terms',d.source.termsUrl));
  if(!d.rows.length){box.append(node('p','No source rows for this selection.'));return;}
  const table=node('table'),wrap=node('div',undefined,'tablewrap'),head=node('thead'),body=node('tbody'),tr=node('tr');
  table.setAttribute('aria-label','FAOSTAT national food balances in thousand tonnes');
  const th=node('th','Original balance element');th.scope='col';tr.append(th);
  for(const year of [2022,2023,2024]){const h=node('th',String(year));h.scope='col';tr.append(h)}head.append(tr);table.append(head,body);
  for(const e of ['5301','5511','5611','5911','5142']){const row=node('tr'),label=node('th',d.rows.find(r=>r.elementCode===e)?.element??e);label.scope='row';row.append(label);
   for(const year of [2022,2023,2024]){const r=d.rows.find(x=>x.elementCode===e&&x.year===year),td=node('td');td.append(node('strong',typeof r?.value==='number'?new Intl.NumberFormat('en-US',{maximumFractionDigits:6}).format(r.value):'Unavailable'),node('small',r?statusLabel(r.status)+(r.sourceFlag?' · '+r.sourceFlag:''):'No source row','pricedetail'));row.append(td)}body.append(row)}
  wrap.append(table);box.append(wrap,evidenceLink('View full JSON evidence','/api/v1/food-balances?'+new URLSearchParams({country,product})));
 }catch{if(id===fbsSerial)box.textContent='Food-balance snapshot unavailable. No substitute values.'}
 finally{if(id===fbsSerial){$('fbsBtn').disabled=false;box.setAttribute('aria-busy','false')}}
};
function resetWFP(){
 wfpSerial++;const c=state.catalog?.wfp;
 $('wfpBtn').disabled=!c?.countries[$('wfpCountry').value]?.products.includes($('wfpProduct').value);
 $('wfpContext').textContent=c?'Frozen country source acquired '+(c.countries[$('wfpCountry').value]?.sourceAccessDate??'unavailable')+' · latest country observation '+(c.countries[$('wfpCountry').value]?.latestObservation??'unavailable')+' · no live price request.':'WFP snapshot catalog unavailable.';
}
$('wfpCountry').onchange=()=>{resetFrozenProducts('wfpCountry','wfpProduct',state.catalog.wfp);resetWFP()};$('wfpProduct').onchange=resetWFP;
$('wfpBtn').onclick=async()=>{
 const id=++wfpSerial,country=$('wfpCountry').value,product=$('wfpProduct').value;$('wfpBtn').disabled=true;$('wfpContext').textContent='Loading the included WFP snapshot…';
 try{
  const d=await api('wfp-prices',{country,product});if(id!==wfpSerial)return;const box=$('wfpContext');box.replaceChildren(node('p',d.countryLabel+' · '+d.productLabel,'pricecaption'));
  if(d.status!=='reported'){box.append(node('p','No verified exact product observations available.'));return}
  box.append(node('p',d.source.attribution,'note'),node('p','Fixed observation window '+d.window.from+'–'+d.window.through+' · '+d.sourceObservationCount+' reported observations in '+d.rows.length+' distinct series · acquired '+d.source.sourceAccessDate,'note'),evidenceLink('Source dataset',d.source.dataset),node('span',' · '),evidenceLink(d.source.license,d.source.licenseUrl));
  const wrap=node('div',undefined,'tablewrap frozen-table'),table=node('table'),head=node('thead'),tr=node('tr'),body=node('tbody');wrap.tabIndex=0;wrap.setAttribute('aria-label','Scrollable WFP price observations');
  for(const title of ['Market / district / region','Exact product subtype','Native price','Reference date / age','Reported history']){const th=node('th',title);th.scope='col';tr.append(th)}head.append(tr);table.append(head,body);
  const regionLabel=node('label','Source-reported region (no boundary join)'),regionSelect=node('select');regionSelect.setAttribute('aria-label','Filter WFP price rows by reported source region');addOption(regionSelect,'','All reported regions');for(const region of [...new Set(d.rows.map(r=>r.region).filter(Boolean))].sort((a,b)=>a.localeCompare(b)))addOption(regionSelect,region,region);regionLabel.append(regionSelect);
  const regionCount=node('p',undefined,'note');
  const renderRegion=()=>{body.replaceChildren();const filtered=d.rows.filter(row=>regionSelect.value===''||row.region===regionSelect.value);regionCount.textContent=filtered.length+' exact market/product series in selected source region filter · no map-boundary join or regional total.';
  for(const row of filtered){const r=node('tr'),place=node('td'),item=node('td'),price=node('td'),ref=node('td');
   place.append(node('strong',row.market),node('small',[row.district,row.region,row.marketId].filter(Boolean).join(' · '),'pricedetail'));
   item.append(node('strong',row.product),node('small',row.productCode+' · '+row.priceFlag+' · '+row.priceType,'pricedetail'));
   price.append(node('strong',row.sourcePrice+' '+row.currency),node('small','per '+row.packageUnit,'pricedetail'));
   ref.append(node('strong',row.observationDate),node('small',row.referenceAgeDays+' days old'+(row.status==='older_than_snapshot_threshold'?' · older than 60 days':''),'pricedetail'));
   r.append(place,item,price,ref,renderPriceHistory(row,d.window));body.append(r)
  }
  }
  regionSelect.onchange=renderRegion;renderRegion();wrap.append(table);box.append(regionLabel,regionCount,wrap,node('p',d.scope,'note'),evidenceLink('View full JSON evidence','/api/v1/wfp-prices?'+new URLSearchParams({country,product})));
 }catch{if(id===wfpSerial)$('wfpContext').textContent='WFP snapshot unavailable. No substitute values.'}
 finally{if(id===wfpSerial)$('wfpBtn').disabled=false}
};
function resetWASDE(){
 wasdeSerial++;const c=state.catalog?.wasde;$('wasdeBtn').disabled=!c?.countries[$('wasdeCountry').value]?.products.includes($('wasdeProduct').value);
 $('wasdeContext').textContent=c?'Report '+c.reportNumber+' · released '+c.releaseDate+' · acquired '+c.sourceAccessDate+' · frozen vintage, marketing years '+c.marketingYears.join(', ')+'.':'WASDE catalog unavailable.';
}
$('wasdeCountry').onchange=()=>{resetFrozenProducts('wasdeCountry','wasdeProduct',state.catalog.wasde);resetWASDE()};$('wasdeProduct').onchange=resetWASDE;
$('wasdeBtn').onclick=async()=>{
 const id=++wasdeSerial,country=$('wasdeCountry').value,product=$('wasdeProduct').value;$('wasdeBtn').disabled=true;$('wasdeContext').textContent='Loading the included WASDE report…';
 try{
  const d=await api('wasde',{country,product});if(id!==wasdeSerial)return;const box=$('wasdeContext');box.replaceChildren(node('p',d.countryLabel+' · '+d.productLabel,'pricecaption'));
  if(d.status!=='reported'){box.append(node('p','No individually reported country/grain balance; no substitute.'));return}
  box.append(node('p',d.source.publisher+' · '+d.source.name+' · Report '+d.source.wasdeNumber+' · released '+d.source.releaseDate+' · acquired '+d.source.sourceAccessDate,'note'),evidenceLink('Official report PDF',d.source.reportPdfUrl),node('span',' · '),evidenceLink('Source CSV',d.source.sourceUrl),node('span',' · '),evidenceLink('Rights information',d.source.rightsReference));
  const wrap=node('div',undefined,'tablewrap frozen-table'),table=node('table'),head=node('thead'),tr=node('tr'),body=node('tbody');wrap.tabIndex=0;wrap.setAttribute('aria-label','Scrollable marketing-year grain balance');const metricHead=node('th','Original metric · Million Metric Tons');metricHead.scope='col';tr.append(metricHead);
  for(const r of d.records){const th=node('th');th.scope='col';th.append(node('strong',r.marketYear),node('small',r.projEstFlag?statusLabel(r.periodStatus)+' · '+r.projEstFlag:'Unflagged — not asserted final','pricedetail'));tr.append(th)}head.append(tr);table.append(head,body);
  for(const key of Object.keys(d.records[0].metrics)){const row=node('tr'),th=node('th',d.records[0].metrics[key].sourceAttribute);th.scope='row';row.append(th);for(const r of d.records)row.append(node('td',r.metrics[key].sourceValue));body.append(row)}
  wrap.append(table);box.append(wrap,node('p','All amounts are original Million Metric Tons on local marketing-year basis; periods can differ between countries. '+d.scope,'note'),evidenceLink('View full JSON evidence','/api/v1/wasde?'+new URLSearchParams({country,product})));
 }catch{if(id===wasdeSerial)$('wasdeContext').textContent='WASDE snapshot unavailable. No substitute values.'}
 finally{if(id===wasdeSerial)$('wasdeBtn').disabled=false}
};

let productionSerial=0;
function resetProduction(){
 productionSerial++;
 $('productionBtn').disabled=!state.catalog?.production;
 const meta=state.catalog?.production;
 $('productionContext').textContent=meta?'Published source revision '+meta.revisionDate+' · accessed '+meta.sourceAccessDate+' · reference years '+meta.years[0]+'–'+meta.years.at(-1)+' · no live request to FAO.':'Historical snapshot catalog unavailable.';
}
$('productionCountry').onchange=resetProduction;$('productionProduct').onchange=resetProduction;
$('productionBtn').onclick=async()=>{
 const id=++productionSerial,country=$('productionCountry').value,product=$('productionProduct').value;
 $('productionBtn').disabled=true;$('productionContext').textContent='Loading the included historical snapshot…';
 try{
  const d=await api('annual-production',{country,product});
  if(id!==productionSerial)return;
  const box=$('productionContext');box.replaceChildren();
  box.append(node('p',d.countryLabel+' · '+d.productLabel+' · '+d.years[0]+'–'+d.years.at(-1),'pricecaption'));
  const credit=node('p',d.source.citation,'note'),source=node('a','Dataset and methodology');source.href=d.source.datasetUrl;source.rel='noopener';source.target='_blank';
  const licence=node('a',d.source.license);licence.href=d.source.licenseUrl;licence.target='_blank';licence.rel='noopener';
  box.append(credit,source,node('span',' · '),licence,node('p','Source revision '+d.source.revisionDate+' · accessed '+d.source.sourceAccessDate+' · included historical snapshot, not live','note'));
  if(d.status==='not_covered'){box.append(node('p','This market is not in the verified annual snapshot.'));return}
  if(d.status==='no_official_records')box.append(node('p','No official-figure quantities in this selected crop and period. Other records were withheld or missing. No substitute values.'));
  const table=node('table'),head=node('thead'),tr=node('tr'),body=node('tbody'),wrap=node('div',undefined,'tablewrap');
  for(const title of ['Reference year','Production (t)','Source flag / availability','Relative scale (same series)']){const th=node('th',title);th.scope='col';tr.append(th)}
  head.append(tr);table.append(head,body);
  const max=Math.max(1,...d.observations.filter(r=>r.status==='reported').map(r=>r.value));
  for(const r of d.observations){
   const row=node('tr'),reported=r.status==='reported',scale=node('td');
   if(reported){const track=node('div',undefined,'track'),fill=node('i');fill.style.width=String(100*r.value/max)+'%';track.append(fill);scale.append(track);scale.setAttribute('aria-hidden','true')}
   else scale.textContent='—';
   const availability=reported?'A · Official figure':r.status==='not_in_source'?'No source row':r.status==='source_missing'?'M · Source missing':r.flag+' · '+r.flagDescription+' (quantity withheld)';
   row.append(node('td',String(r.year)),node('td',reported?new Intl.NumberFormat('en-US',{maximumFractionDigits:6}).format(r.value)+' t':'Unavailable'),node('td',availability),scale);body.append(row);
  }
  wrap.append(table);box.append(wrap,node('p',d.scope,'note'));
  if(product==='rice')box.append(node('p','FAOSTAT primary rice production is reported on a paddy basis, not milled rice for retail.','note'));
  const a=node('a','View full JSON evidence');a.href='./api/v1/annual-production?'+new URLSearchParams({country,product});a.target='_blank';a.rel='noopener';box.append(a);
 }catch{if(id===productionSerial)$('productionContext').textContent='Historical snapshot request unavailable. No substitute values.'}
 finally{if(id===productionSerial)$('productionBtn').disabled=false}
};

$('foodBtn').onclick=async()=>{if(state.mode!=='live'||!Object.hasOwn(state.catalog.countries,state.geo))return;const id=++state.foodSerial,geo=state.geo;$('foodBtn').disabled=true;$('foodContext').textContent='Retrieving annual observations for '+geo+'…';try{const result=await api('food-security',{country:geo});if(id!==state.foodSerial)return;const table=node('table'),head=node('tr');for(const k of ['Indicator','Annual observation','Reference year','Source retrieval (UTC)'])head.append(node('th',k));table.append(head);for(const r of result.indicators){const tr=node('tr'),label=node('td'),a=node('a',r.label);a.href=r.source;a.target='_blank';a.rel='noopener';label.append(a,node('p',r.description,'note'),node('small',r.provider+' · '+r.license));tr.append(label,node('td',r.status==='retrieved'?r.value+'%':'Unavailable'),node('td',r.year??'—'),node('td',r.retrievedAt??'Not retrieved'));table.append(tr)}$('foodContext').replaceChildren(node('p',state.catalog.countries[geo][0]+' · '+result.scope),table)}catch{if(id===state.foodSerial)$('foodContext').textContent='Food-security context unavailable. No substitute figures.'}finally{if(id===state.foodSerial)$('foodBtn').disabled=false}};

$('live').onclick=()=>{if(state.mode==='live')return;state.mode='live';load()};$('demo').onclick=()=>{if(state.mode==='demo')return;state.mode='demo';load()};$('refresh').onclick=load;
for(const k of ['category','window','search'])$(k).oninput=()=>{display();state.compareSerial++;$('comparison').textContent='Filters changed. Compare again.'};
$('auto').onchange=schedule;document.addEventListener('visibilitychange',schedule);window.addEventListener('online',schedule);window.addEventListener('offline',schedule);$('clearHistory').onclick=()=>{history={};try{localStorage.removeItem(HISTORY_KEY)}catch{}displayHistory()};
$('compare').onchange=()=>{state.compareSerial++;$('comparison').textContent='Comparison market changed. Compare again.'};
$('compareBtn').onclick=async()=>{if(!state.data)return;const id=++state.compareSerial,geo=$('compare').value,mode=state.mode;$('comparison').textContent='Loading…';try{const d=await api('snapshot',{country:geo,mode});if(id!==state.compareSerial)return;const count=x=>x.rows.filter(r=>($('category').value==='all'||r.categories.includes($('category').value))&&r.title.toLowerCase().includes($('search').value.toLowerCase())&&($('window').value==='all'||mode==='demo'||Date.parse(r.observedAt)>=Date.now()-3600000*Number($('window').value))).length;$('comparison').replaceChildren(...[state.data,d].map(x=>node('p',consumerCatalog()[x.country][0]+': '+(x.sources[0].status==='unavailable'?'Unavailable':count(x)+' matching topics')+' · '+x.mode+' · comparison snapshot '+(x.retrievedAt??'unavailable'))))}catch(e){if(id===state.compareSerial)$('comparison').textContent='Comparison unavailable.'}};
function download(content,type,name){const url=URL.createObjectURL(new Blob([content],{type}));const a=node('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
$('json').onclick=()=>{if(state.data)download(JSON.stringify({...state.data,rows:selected()},null,2),'application/json','trendatlas.json')};
$('csv').onclick=()=>{if(!state.data)return;download([['country','title','categories','observed_at','approx_search_traffic','signal','mode','classification'],...selected().map(r=>[r.country,r.title,r.categories.join(';'),r.observedAt,r.traffic,r.signal,state.mode,r.classification])].map(r=>r.map(safeCSVCell).join(',')).join('\r\n'),'text/csv','trendatlas.csv')};
$('ownCsv').onchange=async()=>{try{const file=$('ownCsv').files[0];if(!file)return;if(file.size>200000)throw Error('CSV must be below 200 KB');const rows=parseGap(await file.text(),Object.keys(state.catalog.countries));const table=node('table'),head=node('tr');for(const key of ['Country','Product','Period','Unit','Demand','Supply','Unmet count'])head.append(node('th',key));table.append(head);for(const r of rows){let tr=node('tr');Object.values(r).forEach(v=>tr.append(node('td',String(v))));table.append(tr)}$('gap').replaceChildren(node('p','User-supplied aggregate counts · not independently verified.'),table)}catch(e){$('gap').textContent='Rejected: '+e.message}};
for(const id of ['subCountry','subQuery','subPeriod'])$(id).oninput=()=>{$('subResult').textContent='Metadata changed. Re-select the CSV.';$('subCsv').value=''};
$('subCsv').onchange=async()=>{try{const file=$('subCsv').files[0];if(!file)return;if(file.size>100000)throw Error('CSV must be below 100 KB');const meta={country:$('subCountry').value,query:$('subQuery').value,period:$('subPeriod').value};const rows=parseSubregions(await file.text(),meta,Object.keys(state.catalog.countries));const table=node('table'),head=node('tr');for(const k of ['Region','Relative interest (0–100)'])head.append(node('th',k));table.append(head);for(const r of rows){const tr=node('tr');tr.append(node('td',r.region),node('td',r.interest===null?'Unavailable':String(r.interest)));table.append(tr)}$('subResult').replaceChildren(node('p','User-imported Google Trends Explore data · '+state.catalog.countries[meta.country][0]+' · '+meta.query+' · '+meta.period+' · not live or verified'),table)}catch(e){$('subResult').textContent='Rejected: '+e.message}};
try{state.catalog=await api('catalog');const mapCandidate=new URLSearchParams(location.search).get('country');if(countryName(mapCandidate))mapCode=mapCandidate;if(Object.hasOwn(consumerCatalog(),mapCode))state.geo=mapCode;for(const [code,label] of Object.entries(state.catalog.evidence?.countries??{}).sort((a,b)=>a[1].localeCompare(b[1],'en')))addOption($('evidenceCountry'),code,label);$('evidenceCountry').value='IN';for(const [code,label] of Object.entries(state.catalog.evidence?.commodities??{}))addOption($('evidenceCommodity'),code,label);resetEvidence();for(const [code,a] of Object.entries(state.catalog.wdi?.areas??{}).sort((x,y)=>x[1].name.localeCompare(y[1].name,'en')))addOption($('wdiCountry'),code,a.name+' ('+code+')');$('wdiCountry').value='IN';resetWDI();for(const [code,m] of Object.entries(state.catalog.wfp?.countries??{}))addOption($('wfpCountry'),code,m.name);resetFrozenProducts('wfpCountry','wfpProduct',state.catalog.wfp);resetWFP();for(const [code,m] of Object.entries(state.catalog.fbs?.countries??{}))addOption($('fbsCountry'),code,m.name);$('fbsCountry').value='IN';resetFrozenProducts('fbsCountry','fbsProduct',state.catalog.fbs);resetFBS();for(const [code,m] of Object.entries(state.catalog.wasde?.countries??{}))addOption($('wasdeCountry'),code,m.name);$('wasdeCountry').value='IN';resetFrozenProducts('wasdeCountry','wasdeProduct',state.catalog.wasde);$('wasdeProduct').value='rice';resetWASDE();for(const [code,m] of Object.entries(state.catalog.marketPrices?.markets??{}))addOption($('priceCountry'),code,m.name);setPriceCountry();updatePriceEnvironment();for(const [code,m] of Object.entries(state.catalog.production?.countries??{}))addOption($('productionCountry'),code,m.name);for(const [code,p] of Object.entries(state.catalog.production?.products??{}))addOption($('productionProduct'),code,p.name);resetProduction();addOption($('category'),'all','All categories');for(const[c,name]of Object.entries(state.catalog.categories))addOption($('category'),c,name);for(const[k,[name]]of Object.entries(consumerCatalog()).sort((a,b)=>a[1][0].localeCompare(b[1][0],'en')))addOption($('compare'),k,name);for(const[k,[name]]of Object.entries(state.catalog.countries))addOption($('subCountry'),k,name);$('compare').value='US';for(const region of new Set(Object.values(consumerCatalog()).map(x=>x[2])))addOption($('regionFilter'),region,region);countryGrid();worldMap=mountWorldMap({root:$('globalMapRoot'),catalog:state.catalog,initialCode:mapCode,onSelect:mapChosen,insightFor:code=>compactCropInsight(mapCropData,code),extraControls:$('mapLiveCard'),cornerControl:$('inlineFullMapLink')});mapChosen(worldMap.getSelected());fetch('./map-crop-reference.json').then(r=>r.ok?r.json():null).then(d=>{mapCropData=d;worldMap?.selectCountry(mapCode,{notify:false})}).catch(()=>{});load()}catch(e){$('notice').textContent='Catalog unavailable. Reload the page to retry; no market data has loaded.';$('overviewAge').textContent='Catalog unavailable';$('modeTag').textContent='Unavailable';consumerBusy(false);$('refresh').disabled=true;emptyTable('No catalog; no verified data.');$('sources').textContent='No catalog response.'}
