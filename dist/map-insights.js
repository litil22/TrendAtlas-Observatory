export function cropReference(data){
 const crops=['maize','rice','wheat'];const byCountry={};
 if(data?.unit!=='t'||data.elementCode!=='5510')throw Error('Unexpected crop source');
 for(const [code,series] of Object.entries(data.series)){
  if(!/^[A-Z]{2}$/.test(code))continue;
  const years=[...data.years].sort((a,b)=>b-a);
  for(const year of years){
   const rows=crops.flatMap(crop=>{
    const match=(series[crop]??[]).filter(r=>r.year===year&&r.flag==='A'&&r.status==='reported'&&typeof r.value==='number'&&Number.isFinite(r.value)&&r.value>=0);
    return match.length===1?[{crop,label:data.products[crop].name,value:match[0].value}]:[];
   });
   if(rows.length<2)continue;
   const min=Math.min(...rows.map(r=>r.value)),max=Math.max(...rows.map(r=>r.value));
   byCountry[code]={year,compared:rows.length,high:rows.filter(r=>r.value===max),low:rows.filter(r=>r.value===min),allEqual:min===max};
   break;
  }
 }
 return {schemaVersion:1,provider:'FAOSTAT QCL',unit:'tonnes',scope:'Three primary crops: maize, rice and wheat. Official flag A only; latest year with at least two comparable reported quantities.',sourceUrl:data.datasetUrl,license:data.license,revisionDate:data.revisionDate,sourceAccessDate:data.sourceAccessDate,byCountry};
}
export function sourceStatus(snapshot,code){
 if(snapshot?.country!==code||snapshot.mode!=='live'||!Array.isArray(snapshot.sources))return {state:'error',label:'Source check failed',successful:[]};
 const successful=snapshot.sources.filter(s=>['google','bank'].includes(s?.id)&&['retrieved','older observations'].includes(s.status)&&typeof s.retrievedAt==='string'&&Number.isFinite(Date.parse(s.retrievedAt)));
 if(!successful.length)return {state:'unavailable',label:'Sources unavailable',successful:[]};
 const complete=successful.length===snapshot.sources.length;return {state:complete?'retrieved':'partial',label:complete?'Sources retrieved':'Partial retrieval',successful};
}
export function zoomBox(box,scale,centerX=box[0]+box[2]/2,centerY=box[1]+box[3]/2){
 const w=Math.max(125,Math.min(1000,box[2]*scale)),h=w/2;
 return [Math.max(0,Math.min(1000-w,centerX-w/2)),Math.max(0,Math.min(500-h,centerY-h/2)),w,h];
}
export function panBox(box,dx,dy){return zoomBox(box,1,box[0]+box[2]/2+dx,box[1]+box[3]/2+dy)}

export function compactCropInsight(data,code){const d=data?.byCountry?.[code];if(!d)return 'Comparable official crop production unavailable; shortage unknown.';const format=new Intl.NumberFormat('en-US',{maximumFractionDigits:6});const crops=values=>values.map(r=>r.label+' '+format.format(r.value)+' t').join(', ');return d.year+' · '+d.compared+'/3 official crops · '+(d.allEqual?'Tied '+crops(d.high):'Highest '+crops(d.high)+' · Lowest '+crops(d.low))+' · not a shortage measure.';}
