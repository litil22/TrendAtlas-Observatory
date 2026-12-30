import {worldMapData,otherMapUnits,mapMetadata} from './world-map-data.js';

const SVG='http://www.w3.org/2000/svg';
const regionNames=new Intl.DisplayNames(['en'],{type:'region'});
export function countryName(code){return Object.hasOwn(worldMapData,code)?regionNames.of(code):null}
export const mapCountries=Object.keys(worldMapData).map(code=>({code,name:countryName(code),geometry:worldMapData[code].paths.length?'polygon':worldMapData[code].points.length?'representative-point':'selector-only'})).sort((a,b)=>a.name.localeCompare(b.name,'en'));
export function configuredCoverage(catalog,code){
 if(!Object.hasOwn(worldMapData,code))return [];
 const has=(obj,key)=>obj!=null&&Object.hasOwn(obj,key);
 const labels=[];
 if(!catalog?.consumerCountries&&has(catalog?.countries,code))labels.push('Consumer search, annual imports and food-security context');else if(has(catalog?.consumerCountries,code)){const meta=catalog?.consumerCoverage?.areas?.[code];labels.push('Consumer search RSS'+(meta?.feedVerification==='sample-verified'?' (sample verified, not current guarantee)':meta&&!meta.existingConfigured?' (selector-listed, endpoint not sampled in audit)':''));}if(catalog?.consumerCountries&&has(catalog?.countries,code))labels.push('Live annual imports and food-security context');
 if(has(catalog?.wdi?.areas,code)){const n=catalog.wdi.areas[code].reported;labels.push('Historical WDI annual context ('+n+'/3 reported indicators; frozen snapshot)')}
 if(has(catalog?.marketPrices?.markets,code))labels.push('FEWS NET retail-price pilot');
 if(has(catalog?.production?.countries,code))labels.push('Historical crop-production snapshot');
 if(has(catalog?.wfp?.countries,code))labels.push('WFP historical price snapshot');
 if(has(catalog?.fbs?.countries,code))labels.push('FAOSTAT historical food-balance estimates');
 if(has(catalog?.wasde?.countries,code))labels.push('USDA supply and use snapshot');
 return labels;
}
export function describeCountry(catalog,code){
 const item=mapCountries.find(x=>x.code===code);
 if(!item)return null;
 const sources=configuredCoverage(catalog,code);
 return {...item,sources,coverage:sources.length?'configured':'unavailable'};
}
const html=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;if(cls)e.className=cls;return e};
const svg=(tag,attrs={})=>{const e=document.createElementNS(SVG,tag);for(const [key,v] of Object.entries(attrs))e.setAttribute(key,String(v));return e};
const codeIndex=new Map(mapCountries.map(x=>[x.code,x]));
function sourceText(d){return d.sources.length?'Configured sources in this dashboard: '+d.sources.join(' · ')+'. Actual observations may be unavailable or limited by product and reference period.':'Evidence coverage unavailable: no configured source for this country/territory in this dashboard. This is not zero demand, supply, or consumption.'}
function positionText(d){return d.geometry==='polygon'?'Generalized reference boundary':d.geometry==='representative-point'?'Representative source point; boundary not supplied at this scale':'Selectable identifier only; no source geometry or point in this map.'}

// This module never fetches market data itself. A caller can offer an explicit
// evidence request for a configured country after onSelect, or show no coverage.
export function mountWorldMap({root,catalog={},initialCode='IN',onSelect=()=>{},insightFor=null,extraControls=null,cornerControl=null}){
 if(!root||typeof root.replaceChildren!=='function')throw TypeError('World map root element required');
 let selected=codeIndex.has(initialCode)?initialCode:'IN',focusCode=null,subSerial=0,subModule;
 const shell=html('section',undefined,'worldmap');
 const title=html('h2','Explore world countries and territories');shell.append(title);
 const intro=html('p','Select a country or territory by name, code or map. Shading denotes configured evidence, not demand.');
 const layout=html('div',undefined,'worldmap-layout');
 const mapSide=html('div',undefined,'worldmap-map');
 const map=svg('svg',{viewBox:'0 0 1000 500',role:'group','aria-label':'Country reference map. Focus with Tab; arrow keys navigate mapped countries alphabetically; Enter or Space selects. Use the country selector for every area.','data-role':'country-map'});
 const background=svg('rect',{width:1000,height:500,class:'worldmap-ocean'});
 const borders=svg('g',{class:'worldmap-other','aria-hidden':'true'});
 for(const area of otherMapUnits){const path=svg('path',{d:area.path,'fill-rule':'evenodd'});const t=svg('title');t.textContent=area.name+' — source map unit, not a separately assigned ISO alpha-2 country here';path.append(t);borders.append(path)}
 const shapes=svg('g',{class:'worldmap-shapes'}),dots=svg('g',{class:'worldmap-dots','aria-hidden':'true'});
 map.append(background,borders,shapes,dots);
 const legend=html('div',undefined,'worldmap-legend');
 for(const [cls,label] of [['legend-configured','Configured evidence'],['legend-unavailable','Coverage unavailable'],['legend-selected','Selected area'],['legend-point','Representative source point (not a market)']]){
  const item=html('span',undefined,'worldmap-legend-item');const swatch=html('i',undefined,'worldmap-legend-swatch '+cls);swatch.setAttribute('aria-hidden','true');item.append(swatch,document.createTextNode(label));legend.append(item)
 }
 const preview=html('p','','worldmap-preview');preview.setAttribute('data-role','hover-preview');preview.setAttribute('role','status');preview.setAttribute('aria-live','polite');
 mapSide.append(map,legend,preview);if(cornerControl)mapSide.append(cornerControl);
 const controls=html('div',undefined,'worldmap-controls');
 const label=html('label','Country or territory (ISO alpha-2)');
 const select=html('select');select.setAttribute('aria-label','Country or territory');select.setAttribute('data-role','country-select');
 for(const c of mapCountries){const o=html('option',c.name+' ('+c.code+')');o.value=c.code;select.append(o)}label.append(select);
 const selectedPanel=html('div',undefined,'worldmap-selected');selectedPanel.setAttribute('role','status');selectedPanel.setAttribute('aria-live','polite');selectedPanel.setAttribute('data-role','selected-country');
 const help=html('p','Keyboard: Tab to the map, use arrow keys to move alphabetically between mapped areas, and Enter or Space to select. The native country selector includes all 249 entries and is easier for small islands and touch devices.','worldmap-note');
 const sub=html('details',undefined,'worldmap-subdivision');
 sub.append(html('summary','Subdivision names and codes (reference only)'));
 const subContent=html('div');subContent.setAttribute('data-role','subdivision-list');sub.append(subContent);
 controls.append(label);if(extraControls)controls.append(extraControls);controls.append(selectedPanel,help,sub);layout.append(mapSide,controls);
 const caveat=html('p','Natural Earth 1:50m generalised map units and tiny-country points, v5.1.2, public domain. De facto source representation is not a statement of sovereignty, political recognition or territorial claims. Source map units without an assigned ISO code here are not separate selectable countries. Of 249 selectable ISO areas, '+mapMetadata.polygonCount+' have polygon geometry; '+mapMetadata.pointOnlyCodes.join(', ')+' are point-only; '+mapMetadata.selectorOnlyCodes.join(', ')+' are selector-only. No state/province boundaries, market points, or actual measured regional demand are implied.','worldmap-note');
 const attribution=html('p','Map source: ');const ne=html('a','Natural Earth');ne.href='https://www.naturalearthdata.com/about/terms-of-use/';ne.rel='noopener';ne.target='_blank';const iso=html('a','ISO 3166 codes');iso.href='https://www.iso.org/iso-3166-country-codes.html';iso.rel='noopener';iso.target='_blank';attribution.append(ne,document.createTextNode(' · '),iso);attribution.className='worldmap-note';
 shell.append(intro,layout,caveat,attribution);root.replaceChildren(shell);
 const groups=new Map(),pointGroups=new Map(),mapped=mapCountries.filter(x=>x.geometry!=='selector-only').map(x=>x.code);
 function showPreview(code,prefix='Inspecting'){
  const d=describeCountry(catalog,code);
  preview.textContent=prefix+': '+d.name+' ('+d.code+') · '+(d.sources.length?'evidence configured':'coverage unavailable')+' · '+positionText(d)+'.'+(typeof insightFor==='function'?' '+insightFor(code):'');
 }
 function syncSelection(){
  select.value=selected;
  const d=describeCountry(catalog,selected);
  selectedPanel.replaceChildren(html('strong',d.name+' ('+d.code+')'),html('p',sourceText(d)),html('p',positionText(d),'worldmap-note'));
  selectedPanel.dataset.iso=selected;selectedPanel.dataset.coverage=d.coverage;
  for(const [code,g] of groups){const active=code===selected;g.setAttribute('aria-pressed',String(active));g.classList.toggle('is-selected',active)}
  for(const [code,g] of pointGroups)g.classList.toggle('is-selected',code===selected);
  focusCode=groups.has(selected)?selected:mapped[0];for(const [code,g] of groups)g.setAttribute('tabindex',code===focusCode?'0':'-1');
  showPreview(selected,'Selected');
 }
 async function refreshSubdivisions(){
  const id=++subSerial,code=selected;subContent.replaceChildren();
  if(!sub.open)return;
  subContent.textContent='Loading historical name reference…';
  try{
   subModule??=import('./world-map-subdivisions.js');const {subdivisionNames,subdivisionMetadata}=await subModule;
   if(id!==subSerial||!sub.open)return;
   const rows=subdivisionNames[code]??[];
   subContent.replaceChildren(html('p',countryName(code)+' ('+code+') · '+rows.length+' subdivision names in the included iso-codes snapshot. Reference names and codes only, not verified current boundaries or measured locations. Source inventory: '+subdivisionMetadata.countryCount+' countries/territories.','worldmap-note'));
   if(!rows.length){subContent.append(html('p','No subdivision name entries in this snapshot. Coverage unavailable.'));return}
   const list=html('ul');
   for(const [id,name,type,parent] of rows){const li=html('li',name+' ('+id+') · '+type+(parent?' · parent '+parent:''));list.append(li)}
   subContent.append(list);
  }catch{if(id===subSerial)subContent.textContent='Subdivision reference unavailable. No substitute names or coordinates.'}
 }
 function choose(code,{notify=true}={}){
  if(!codeIndex.has(code))return false;
  selected=code;syncSelection();refreshSubdivisions();
  if(notify)onSelect(describeCountry(catalog,code));
  return true;
 }
 function moveFocus(code,delta){
  const i=mapped.indexOf(code),next=mapped[(i+delta+mapped.length)%mapped.length];
  focusCode=next;for(const [c,g] of groups)g.setAttribute('tabindex',c===next?'0':'-1');groups.get(next).focus();
 }
 function attachEvents(g,code){
  g.addEventListener('pointerenter',()=>showPreview(code));g.addEventListener('pointerleave',()=>showPreview(selected,'Selected'));
  g.addEventListener('click',()=>choose(code));
 }
 for(const c of mapCountries){
  const code=c.code,d=worldMapData[code];if(c.geometry==='selector-only')continue;
  const configured=configuredCoverage(catalog,code).length>0;
  const g=svg('g',{role:'button',tabindex:'-1','aria-label':'Select '+c.name+' ('+code+') — '+(configured?'configured evidence':'coverage unavailable'),'aria-pressed':'false','data-iso':code,class:'worldmap-area '+(configured?'has-evidence':'no-evidence')});
  const t=svg('title');t.textContent=c.name+' ('+code+')';g.append(t);
  for(const path of d.paths)g.append(svg('path',{d:path,'fill-rule':'evenodd'}));
  // Point-only areas need a focusable element too. Draw a marker in its
  // interactive group, while ordinary tiny-country circles are layered above polygons.
  if(!d.paths.length)for(const [cx,cy] of d.points)g.append(svg('circle',{cx,cy,r:5,class:'worldmap-point'}));
  groups.set(code,g);shapes.append(g);attachEvents(g,code);
  g.addEventListener('focus',()=>showPreview(code,'Focused'));g.addEventListener('blur',()=>showPreview(selected,'Selected'));
  g.addEventListener('keydown',e=>{
    if(e.key==='Enter'||e.key===' '){e.preventDefault();choose(code);g.focus()}
    else if(['ArrowLeft','ArrowUp','ArrowRight','ArrowDown','Home','End'].includes(e.key)){
      e.preventDefault();if(e.key==='Home'||e.key==='End'){const next=e.key==='Home'?mapped[0]:mapped.at(-1);focusCode=next;for(const [c,g] of groups)g.setAttribute('tabindex',c===next?'0':'-1');groups.get(next).focus()}else moveFocus(code,['ArrowLeft','ArrowUp'].includes(e.key)?-1:1)
    }
  });
  if(d.points.length){
   const pg=svg('g',{'data-point-iso':code,class:'worldmap-pointgroup '+(configured?'has-evidence':'no-evidence')});
   for(const [cx,cy] of d.points){const dot=svg('circle',{cx,cy,r:5,class:'worldmap-point'});const tt=svg('title');tt.textContent=c.name+' ('+code+') — representative source point';dot.append(tt);pg.append(dot)}
   pointGroups.set(code,pg);dots.append(pg);attachEvents(pg,code);
  }
 }
 select.addEventListener('change',()=>choose(select.value));sub.addEventListener('toggle',refreshSubdivisions);
 choose(selected,{notify:false});
 return {selectCountry:choose,getSelected:()=>describeCountry(catalog,selected),destroy:()=>{subSerial++;root.replaceChildren()}};
}
