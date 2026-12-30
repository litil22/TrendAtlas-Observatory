import {admin1Index} from './admin1-index.js';

const SVG='http://www.w3.org/2000/svg';
const names=new Intl.DisplayNames(['en'],{type:'region'});
const html=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const svg=(tag,attrs={})=>{const el=document.createElementNS(SVG,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));return el};
export function admin1Availability(code){return typeof code==='string'&&Object.hasOwn(admin1Index,code)?admin1Index[code]:null}
export function regionLabel(row){return row.name+' ('+row.sourceCode+')'+(row.duplicateSourceCode?' · source record '+row.id:'')}
export function formatCodeStatus(row){return row.duplicateSourceCode?'Repeated source code; not a unique administrative identifier.':!row.codeInReference?'Source code absent from the included newer ISO reference; not treated as a current code.':'Source code also present in the included ISO reference; this does not verify current boundary geometry.'}
export function zoomRegionBox(bbox,view=[0,0,960,560]){
 if(!Array.isArray(bbox)||bbox.length!==4||!bbox.every(Number.isFinite)||bbox[2]<bbox[0]||bbox[3]<bbox[1])return null;
 const minX=Math.max(view[0],bbox[0]),minY=Math.max(view[1],bbox[1]),maxX=Math.min(view[0]+view[2],bbox[2]),maxY=Math.min(view[1]+view[3],bbox[3]);
 if(maxX<minX||maxY<minY)return null;
 const w=Math.min(view[2],Math.max(80,(maxX-minX)*1.22)),h=Math.min(view[3],Math.max(70,(maxY-minY)*1.22));
 return [Math.max(view[0],Math.min(view[0]+view[2]-w,(minX+maxX-w)/2)),Math.max(view[1],Math.min(view[1]+view[3]-h,(minY+maxY-h)/2)),w,h].map(x=>Math.round(x*10)/10);
}
export const defaultAdmin1Loader=async code=>{
 if(!admin1Availability(code))throw Error('Unsupported map country');
 const res=await fetch('./admin1/'+code+'.json');
 if(!res.ok)throw Error('Boundary reference unavailable');
 return res.json();
};
export function mountAdmin1Explorer({root,initialCountry='IN',loader=defaultAdmin1Loader,onSelect=()=>{}}){
 if(!root||typeof root.replaceChildren!=='function')throw TypeError('Admin1 explorer root element required');
 const shell=html('section',undefined,'admin1-explorer'),heading=html('h3','State / province boundary reference');
 const caption=html('p','Source polygons describe historical map boundaries, not current demand, stocks, sales, or food-security estimates. No validated state/province evidence join is configured.','admin1-note');
 const regionStatus=html('div','','admin1-status');regionStatus.setAttribute('role','status');regionStatus.setAttribute('aria-live','polite');regionStatus.dataset.role='admin1-status';
 const legacyBtn=html('button','Load former zones (historical reference)','admin1-button');legacyBtn.hidden=true;
 const view=html('div','', 'admin1-view');
 const caveat=html('p','Natural Earth 10m admin-1 v5.1.1 (2022 archive); public domain, beta, generalised de facto source map, not a current legal boundary or sovereignty statement. Some source codes and administrative structures are outdated or incomplete. No geographic or market values are inferred.','admin1-note');
 const attribution=html('a','Source and methodology');attribution.href='https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-1-states-provinces/';attribution.rel='noopener';attribution.target='_blank';caveat.append(document.createTextNode(' '),attribution);
 shell.append(heading,caption,regionStatus,legacyBtn,view,caveat);root.replaceChildren(shell);
 let country=null,serial=0,current=null;
 const cache=new Map();
 function render(data){
  current=data;view.replaceChildren();
  const body=html('div',undefined,'admin1-layout'),mapWrap=html('div',undefined,'admin1-mapwrap'),map=svg('svg',{role:'group','aria-label':'Reference map of '+names.of(data.country)+' source regions. Tab, arrow keys to move, Enter selects. Native region selector has all source records.',viewBox:data.viewBox.join(' '),'data-role':'admin1-map'});
  const background=svg('rect',{x:0,y:0,width:960,height:560,class:'admin1-ocean'});map.append(background);
  const group=svg('g');map.append(group);
  const preview=html('p','Select a source region by pointer, touch or keyboard.','admin1-preview');preview.dataset.role='admin1-preview';preview.setAttribute('role','status');
  mapWrap.append(map,preview);
  const controls=html('div',undefined,'admin1-controls');
  const label=html('label','Source region'),select=html('select');select.dataset.role='admin1-select';select.setAttribute('aria-label','Source administrative region');label.append(select);
  const placeholder=html('option','Choose a source region');placeholder.value='';select.append(placeholder);
  for(const row of data.regions){const o=html('option',regionLabel(row));o.value=row.id;select.append(o)}
  const details=html('div','No source region selected.','admin1-selected');details.dataset.role='admin1-selected';details.setAttribute('role','status');details.setAttribute('aria-live','polite');
  const actions=html('div',undefined,'admin1-actions'),zoom=html('button','Zoom selected region','admin1-button'),reset=html('button','Reset country zoom','admin1-button');zoom.disabled=true;reset.disabled=true;actions.append(zoom,reset);
  const help=html('p','Small areas: use the native region list. Tab into the map and use arrow keys to move between mapped regions by name, Enter or Space to select.','admin1-note');
  controls.append(label,details,actions,help);body.append(mapWrap,controls);view.append(body);
  const byId=new Map(data.regions.map(x=>[x.id,x])),groups=new Map(),mapped=data.regions.filter(x=>x.path||x.point).map(x=>x.id);
  let selection=null,focusId=mapped[0]??null;
  function show(row,kind='Inspecting'){preview.textContent=kind+': '+regionLabel(row)+'. Source boundary reference only; no validated regional evidence.'}
  function resetPreview(){if(selection)show(byId.get(selection),'Selected');else preview.textContent='Select a source region by pointer, touch or keyboard.'}
  function updateFocus(id){focusId=id;for(const [k,g] of groups)g.setAttribute('tabindex',k===focusId?'0':'-1')}
  function choose(id){
   const row=byId.get(id);if(!row)return;
   selection=id;select.value=id;
   for(const [k,g] of groups){g.classList.toggle('is-selected',k===id);g.setAttribute('aria-pressed',String(k===id))}
   if(groups.has(id))updateFocus(id);
   details.replaceChildren(html('strong',regionLabel(row)),html('p','Natural Earth source record: '+row.id),html('p',formatCodeStatus(row),'admin1-note'),html('p','Regional evidence coverage unavailable: no validated WFP/FEWS locality-to-boundary join. National sources remain separate.'));
   details.dataset.region=id;details.dataset.coverage='unavailable';zoom.disabled=!row.bbox;show(row,'Selected');
   onSelect({country:data.country,id:row.id,region:row.name,sourceCode:row.sourceCode,codeInReference:row.codeInReference,duplicateSourceCode:row.duplicateSourceCode,legacy:data.legacy,coverage:'unavailable'});
  }
  for(const row of data.regions){
   if(!row.path&&!row.point)continue;
   const g=svg('g',{role:'button','aria-pressed':'false','aria-label':'Select source region '+regionLabel(row),tabindex:'-1','data-region-id':row.id,class:'admin1-region'});
   const title=svg('title');title.textContent=regionLabel(row);g.append(title);
   if(row.path)g.append(svg('path',{d:row.path,'fill-rule':'evenodd'}));
   else if(row.point)g.append(svg('circle',{cx:row.point[0],cy:row.point[1],r:7}));
   g.addEventListener('pointerenter',()=>show(row));g.addEventListener('pointerleave',resetPreview);
   g.addEventListener('focus',()=>show(row,'Focused'));g.addEventListener('blur',resetPreview);
   g.addEventListener('click',()=>choose(row.id));
   g.addEventListener('keydown',e=>{
    if(e.key==='Enter'||e.key===' '){e.preventDefault();choose(row.id);g.focus()}
    else if(['ArrowLeft','ArrowUp','ArrowRight','ArrowDown','Home','End'].includes(e.key)){
     e.preventDefault();const delta=['ArrowLeft','ArrowUp'].includes(e.key)?-1:1,i=mapped.indexOf(row.id),next=e.key==='Home'?mapped[0]:e.key==='End'?mapped.at(-1):mapped[(i+delta+mapped.length)%mapped.length];updateFocus(next);groups.get(next).focus();
    }
   });
   group.append(g);groups.set(row.id,g)
  }
  if(focusId)updateFocus(focusId);
  select.addEventListener('change',()=>{if(select.value)choose(select.value);else{selection=null;for(const g of groups.values()){g.classList.remove('is-selected');g.setAttribute('aria-pressed','false')}details.replaceChildren(html('p','No source region selected.'));delete details.dataset.region;delete details.dataset.coverage;zoom.disabled=true;reset.click();resetPreview()}});
  zoom.addEventListener('click',()=>{const row=byId.get(selection),vb=zoomRegionBox(row?.bbox,data.viewBox);if(vb){map.setAttribute('viewBox',vb.join(' '));reset.disabled=false}});
  reset.addEventListener('click',()=>{map.setAttribute('viewBox',data.viewBox.join(' '));reset.disabled=true});
 }
 async function requestCountry(code,{allowLegacy=false}={}){
  const id=++serial;country=code;current=null;view.replaceChildren();legacyBtn.hidden=true;legacyBtn.onclick=null;
  const meta=admin1Availability(code);
  if(!meta){regionStatus.textContent='Source boundary coverage unavailable for '+(typeof code==='string'&&/^[A-Z]{2}$/.test(code)?names.of(code)+' ('+code+')':'this area')+'. No regional geometry or measurements inferred.';return false}
  if(meta.legacy&&!allowLegacy){regionStatus.textContent=names.of(code)+' ('+code+'): '+meta.note+' Current province geometry unavailable in this source.';legacyBtn.hidden=false;legacyBtn.onclick=()=>requestCountry(code,{allowLegacy:true});return false}
  regionStatus.textContent='Loading '+names.of(code)+' ('+code+') '+(meta.legacy?'legacy zones':'source boundaries')+'…';
  try{
   let data=cache.get(code);if(!data){data=await loader(code);if(data.country!==code||!Array.isArray(data.regions)||data.regions.length!==meta.regions||!Array.isArray(data.viewBox))throw Error('Invalid boundary reference');cache.set(code,data)}
   if(id!==serial)return false;
   regionStatus.textContent=names.of(code)+' ('+code+') · '+(meta.legacy?'LEGACY ZONES, NOT CURRENT PROVINCES · ':'')+data.note;
   render(data);return true;
  }catch{if(id===serial)regionStatus.textContent='Boundary reference unavailable for '+names.of(code)+' ('+code+'). No substitute geometry.';return false}
 }
 requestCountry(initialCountry);
 return {setCountry:requestCountry,getCountry:()=>country,getMapData:()=>current,destroy:()=>{serial++;root.replaceChildren()}};
}
