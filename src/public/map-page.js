import {mountWorldMap,countryName} from './world-map.js';
import {mountAdmin1Explorer} from './admin1-explorer.js';
import {sourceStatus,zoomBox,panBox,compactCropInsight} from './map-insights.js';
const $=id=>document.getElementById(id);
const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const num=new Intl.NumberFormat('en-US',{maximumFractionDigits:20});
let catalog={},cropData=null,map,regional=null,selected='IN',serial=0,controller,viewBox=[0,0,1000,500];
const candidate=new URLSearchParams(location.search).get('country');if(countryName(candidate))selected=candidate;
let mapOnly=new URLSearchParams(location.search).get('view')==='map-only',countryControl=null,countrySide=null;
function updateMapURL(){
 const params=new URLSearchParams(location.search);params.set('country',selected);
 if(mapOnly)params.set('view','map-only');else params.delete('view');
 const url=location.pathname+'?'+params.toString()+location.hash;
 if(url!==location.pathname+location.search+location.hash)history.replaceState(null,'',url);
}
function setMapOnly(active,{syncURL=true}={}){
 mapOnly=active;document.body.classList.toggle('map-only',active);
 $('mapOnly').setAttribute('aria-pressed',String(active));$('mapOnly').textContent=active?'Show details':'Map only';
 if(countryControl&&countrySide){if(active)$('mapControls').prepend(countryControl);else countrySide.prepend(countryControl);}
 if(syncURL)updateMapURL();
}
setMapOnly(mapOnly,{syncURL:false});
$('mapOnly').onclick=()=>setMapOnly(!mapOnly);

const supported=()=>Object.hasOwn(catalog.consumerCountries??catalog.countries??{},selected);
function mark(state,label,detail){$('mapStatus').dataset.state=state;$('mapStatus').textContent=label;$('lastChecked').textContent=detail;}
function insight(code,kind='Selected'){
 const name=countryName(code)??code;$('insightTitle').textContent=kind+': '+name+' ('+code+')';const el=$('cropInsight'),d=cropData?.byCountry?.[code];el.replaceChildren();
 if(!d){el.append(node('p','Comparable official crop production unavailable for this area.','map-note'));}
 else{
  el.append(node('p',d.year+' · '+d.compared+'/3 crops · tonnes · official flag A · historical','map-note'));
  if(d.allEqual){el.append(node('p','Reported crops tied: '+d.high.map(r=>r.label+' '+num.format(r.value)+' t').join('; ')));}
  else{
   for(const [cls,label,rows] of [['crop-high','Highest reported production',d.high],['crop-low','Lowest reported production (not shortage)',d.low]]){
    const p=node('p',undefined,'crop-result '+cls);p.append(node('strong',label),node('span',rows.map(r=>r.label+' · '+num.format(r.value)+' t').join('; ')));el.append(p);
   }
  }
  const p=node('p',undefined,'map-note'),a=node('a','FAOSTAT QCL');a.href='https://data.fao.org/catalog/iso/d24a448b-3b62-4c09-8c1d-4a39bb599876';a.rel='noopener noreferrer';p.append(a,document.createTextNode(' · '+cropData.license+' · revision '+cropData.revisionDate+' · accessed '+cropData.sourceAccessDate));el.append(p);
 }
 el.append(node('p','Verified shortage unavailable. Production alone does not measure shortage, demand, supply gaps or stocks.','map-note'));
}
function resetSource(){serial++;controller?.abort();controller=null;$('checkFeed').disabled=!supported();mark('neutral',supported()?'No live feed checked':'Feed not configured',supported()?'No live feed checked for '+countryName(selected)+'.':'No supported public consumer feed for this area. Historical sources remain separate.');}
function chosen(d){const changed=selected!==d.code;selected=d.code;insight(selected);if(changed||!$('lastChecked').dataset.initialized){resetSource();$('lastChecked').dataset.initialized='true'}const jump='/?country='+encodeURIComponent(selected)+'#globalPanel';$('selectedDashboard').href=jump;$('exitMap').href=jump;$('collapseMap').href=jump;updateMapURL();$('mapAdminSummary').textContent=countryName(selected)+' · State / province boundary reference';if($('mapAdmin').open&&regional)regional.setCountry(selected);}
function apply(v){viewBox=v;document.querySelector('[data-role=country-map]').setAttribute('viewBox',v.join(' '));$('zoomIn').disabled=v[2]<=125;$('zoomOut').disabled=v[2]>=1000;for(const b of document.querySelectorAll('[data-pan]'))b.disabled=v[2]>=1000;}
function boundsInViewport(g){try{const b=g.getBBox();if(b.width>500)return [0,0,1000,500];const width=Math.max(125,Math.min(1000,Math.max(b.width*1.4,b.height*2.8)));return zoomBox([0,0,width,width/2],1,b.x+b.width/2,b.y+b.height/2)}catch{return [0,0,1000,500]}}
$('checkFeed').addEventListener('click',async()=>{
 if(!supported())return;
 const code=selected,id=++serial;controller?.abort();controller=new AbortController();const requestController=controller;const timeout=setTimeout(()=>requestController.abort(),20000);
 $('checkFeed').disabled=true;mark('fetching','Checking public sources','Request started '+new Date().toISOString()+' · '+countryName(code));
 try{
  const r=await fetch('/api/v1/snapshot?'+new URLSearchParams({country:code,mode:'live'}),{signal:requestController.signal});if(!r.ok)throw Error();const d=await r.json();if(id!==serial)return;
  const status=sourceStatus(d,code),receipts=status.successful.map(s=>(s.id==='google'?'Google Trends':'World Bank annual context')+' '+s.retrievedAt).join(' · ');
  mark(status.state,status.label,'Checked '+new Date().toISOString()+(receipts?' · Retrieval receipts: '+receipts:' · No successful source retrieval.'));
 }catch{if(id===serial)mark('error','Source check failed','Checked '+new Date().toISOString()+' · no verified response.');}
 finally{clearTimeout(timeout);if(id===serial){$('checkFeed').disabled=false;controller=null;}}
});
$('mapAdmin').addEventListener('toggle',()=>{if(!$('mapAdmin').open)return;if(!regional)regional=mountAdmin1Explorer({root:$('admin1Root'),initialCountry:selected});else regional.setCountry(selected);});
try{const r=await fetch('/api/v1/catalog',{signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error();const d=await r.json();if(!d.countries||!d.evidence)throw Error();catalog=d;$('mapCatalogStatus').textContent='249 selectable areas · configured evidence is not measured demand.';}catch{$('mapCatalogStatus').textContent='Coverage catalog unavailable; this reference map cannot determine configured evidence. No market values loaded.';}
try{const r=await fetch('/map-crop-reference.json',{signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error();cropData=await r.json();}catch{}
map=mountWorldMap({root:$('globalMapRoot'),catalog,initialCode:selected,onSelect:chosen,insightFor:code=>compactCropInsight(cropData,code),cornerControl:$('collapseMap')});
const side=document.querySelector('.worldmap-controls');countrySide=side;countryControl=side.querySelector('label');side.insertBefore($('mapInspector'),side.querySelector('.worldmap-selected'));document.querySelector('.worldmap-map').prepend($('mapControls'));setMapOnly(mapOnly,{syncURL:false});
const svg=document.querySelector('[data-role=country-map]');apply(viewBox);chosen(map.getSelected());
const hoverCode=e=>e.target.closest?.('[data-iso],[data-point-iso]');
svg.addEventListener('pointerover',e=>{const g=hoverCode(e);if(g){const code=g.dataset.iso??g.dataset.pointIso;insight(code,'Inspecting')}});
svg.addEventListener('pointerout',e=>{const g=hoverCode(e);if(g&&!g.contains(e.relatedTarget))insight(selected)});
svg.addEventListener('focusin',e=>{const g=hoverCode(e);if(g)insight(g.dataset.iso??g.dataset.pointIso,'Focused')});
svg.addEventListener('focusout',e=>{if(!svg.contains(e.relatedTarget))insight(selected)});
$('zoomIn').onclick=()=>apply(zoomBox(viewBox,.7));$('zoomOut').onclick=()=>apply(zoomBox(viewBox,1/.7));$('resetView').onclick=()=>apply([0,0,1000,500]);
$('zoomArea').onclick=()=>{const g=svg.querySelector('[data-iso="'+selected+'"]');if(g)apply(boundsInViewport(g));};
for(const btn of document.querySelectorAll('[data-pan]'))btn.onclick=()=>{const step=viewBox[2]/5;const [dx,dy]=({left:[-step,0],right:[step,0],up:[0,-step/2],down:[0,step/2]})[btn.dataset.pan];apply(panBox(viewBox,dx,dy))};

