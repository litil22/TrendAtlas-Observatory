// The projection clock is a mathematical display, never a feed of reported births.
export function birthProjectionAt(data,now=Date.now()){
 if(!Number.isFinite(now))return null;
 const date=new Date(now),year=date.getUTCFullYear();
 const row=data?.populationRows?.find(r=>r.year===year&&r.status==='medium_projection');
 if(!row||!Number.isSafeInteger(row.birthsPersons)||row.birthsPersons<0)return null;
 const start=Date.UTC(year,0,1),end=Date.UTC(year+1,0,1),span=end-start;
 const elapsed=Math.floor(Math.max(0,Math.min(span,now-start)));
 return {year,annualBirths:row.birthsPersons,estimatedElapsed:Number(BigInt(row.birthsPersons)*BigInt(elapsed)/BigInt(span)),averagePerSecond:row.birthsPersons/(span/1000),daysInYear:span/86400000};
}
function exactDecimal(text){const [whole,fraction]=String(text).split('.');return whole.replace(/\B(?=(\d{3})+(?!\d))/g,',')+(fraction===undefined?'':'.'+fraction)}
const nf=new Intl.NumberFormat('en-US'),idx=new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}),rate=new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const $=id=>document.getElementById(id);
function node(tag,content,cls){const e=document.createElement(tag);if(content!==undefined)e.textContent=content;if(cls)e.className=cls;return e}
function svg(tag,attrs={},content){const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(content!==undefined)e.textContent=content;return e}
function sourceLink(label,href){const a=node('a',label);a.href=href;a.target='_blank';a.rel='noopener noreferrer';return a}
export function validWorldData(d){
 return d?.schemaVersion===1&&d.scope==='World aggregate only'&&d.baselineYear===2010&&d.latestFoodDataYear===2024&&d.comparisonRows?.length===15&&d.comparisonRows.every((r,i)=>r.year===2010+i&&Number.isFinite(r.populationIndex2010)&&Number.isFinite(r.foodEnergyIndex2010)&&r.foodSourceFlag==='E')&&d.comparisonRows[0].populationIndex2010===100&&d.comparisonRows[0].foodEnergyIndex2010===100&&Array.isArray(d.populationRows);
}
function makeChart(rows){
 const chart=svg('svg',{viewBox:'0 0 680 260',role:'img','aria-label':'Indexed global population and annual estimated food energy supply, 2010 equals 100, through 2024.',preserveAspectRatio:'xMidYMid meet'});
 const w=680,h=260,x0=48,y0=220,x1=663,y1=18,max=Math.ceil(Math.max(...rows.map(r=>Math.max(r.populationIndex2010,r.foodEnergyIndex2010)))/10)*10;
 const y=v=>y0-(v-100)/(max-100)*(y0-y1),x=i=>x0+(x1-x0)*i/(rows.length-1);
 for(let v=100;v<=max;v+=10){chart.append(svg('line',{x1:x0,x2:x1,y1:y(v),y2:y(v),class:'wp-grid'}),svg('text',{x:39,y:y(v)+4,'text-anchor':'end',class:'wp-axis'},String(v)))}
 for(const i of [0,4,9,14])chart.append(svg('text',{x:x(i),y:245,'text-anchor':i===0?'start':i===14?'end':'middle',class:'wp-axis'},String(rows[i].year)));
 for(const [key,cls] of [['populationIndex2010','wp-pop'],['foodEnergyIndex2010','wp-food']]){
  const points=rows.map((r,i)=>[x(i),y(r[key])]);
  if(cls==='wp-pop'){chart.append(svg('polyline',{points:points.slice(0,-1).map(p=>p.join(',')).join(' '),class:cls+' wp-line'}),svg('polyline',{points:points.slice(-2).map(p=>p.join(',')).join(' '),class:cls+' wp-line wp-projection'}));}
  else chart.append(svg('polyline',{points:points.map(p=>p.join(',')).join(' '),class:cls+' wp-line'}));
  const end=points.at(-1);chart.append(svg('circle',{cx:end[0],cy:end[1],r:4,class:cls+' wp-end'}));
 }
 return chart;
}
export function mountWorldPopulationFood({root=$('worldPopFoodPanel'),getData=()=>fetch('/api/v1/world-pop-food').then(r=>{if(!r.ok)throw Error('Unavailable');return r.json()}),now=()=>Date.now()}={}){
 if(!root)return;
 const status=$('wpStatus'),clock=$('wpBirthClock'),pause=$('wpBirthPause'),content=$('wpContent');
 let timer=null,data=null,paused=false,disposed=false;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 function stop(){if(timer!==null)clearTimeout(timer);timer=null}
 function renderClock(){
  stop();if(disposed||!data)return;const p=birthProjectionAt(data,now());
  if(!p){clock.textContent='Projection unavailable for current UTC year';$('wpBirthRate').textContent='No modeled rate available';pause.disabled=true;return}
  clock.textContent=nf.format(p.estimatedElapsed);$('wpBirthYear').textContent=p.year+' UTC year-to-date · modeled';
  $('wpBirthRate').textContent=rate.format(p.averagePerSecond)+' births/sec average · '+nf.format(p.annualBirths)+' projected births in '+p.year;
  if(!paused&&document.visibilityState==='visible')timer=setTimeout(renderClock,reduced.matches?60000:1000);
 }
 function reset(){stop();if(!paused)renderClock()}
 pause.onclick=()=>{paused=!paused;pause.setAttribute('aria-pressed',String(paused));pause.textContent=paused?'Resume modeled counter':'Pause modeled counter';paused?stop():renderClock()};
 document.addEventListener('visibilitychange',reset);reduced.addEventListener('change',reset);
 getData().then(d=>{
  if(disposed)return;if(!validWorldData(d))throw Error('Invalid source data');
  data=d;const last=d.comparisonRows.at(-1);
  $('wpPopulationIndex').textContent=idx.format(last.populationIndex2010);$('wpFoodIndex').textContent=idx.format(last.foodEnergyIndex2010);
  $('wpPopulationValue').textContent=nf.format(last.populationPersons)+' persons · 1 July '+last.year+' · UN medium projection';
  $('wpFoodValue').textContent=exactDecimal(last.foodEnergyMillionKcalSourceExact)+' million kcal · '+last.year+' · FAO E estimate';
  $('wpPerCapita').textContent=idx.format(last.foodPerCapitaKcalDay);$('wpPerCapitaUnit').textContent='kcal/person/day · '+last.year+' · FAO E estimate';
  $('wpChart').replaceChildren(makeChart(d.comparisonRows));
  const body=$('wpTableBody');for(const r of d.comparisonRows){const tr=node('tr');for(const v of [r.year,idx.format(r.populationIndex2010),idx.format(r.foodEnergyIndex2010),r.populationStatus==='medium_projection'?'Medium projection':'Historical estimate','FAO E estimate'])tr.append(node('td',v));body.append(tr)}
  $('wpSourceLinks').append(sourceLink('UN WPP 2024 source',d.sources.population.sourceUrl),node('span',' · '),sourceLink(d.sources.population.license,d.sources.population.licenseUrl),node('span',' · '),sourceLink('FAOSTAT data catalogue',d.sources.food.catalogUrl),node('span',' · '),sourceLink(d.sources.food.license,d.sources.food.licenseUrl),node('span',' · '),sourceLink('FAO database terms',d.sources.food.termsUrl),node('span',' · '),sourceLink('Full JSON evidence','/api/v1/world-pop-food'));
  status.textContent='Frozen annual global evidence · UN and FAO retrieved '+d.sources.food.retrievedUTC+' · FAO edition 2026-12-21 · latest common year '+last.year;
  content.hidden=false;pause.disabled=false;renderClock();
 }).catch(()=>{if(!disposed){status.textContent='Source snapshot unavailable. No substitute values.';content.hidden=true}});
 return{dispose(){disposed=true;stop();document.removeEventListener('visibilitychange',reset);reduced.removeEventListener('change',reset)}};
}
if(typeof document!=='undefined')mountWorldPopulationFood();
