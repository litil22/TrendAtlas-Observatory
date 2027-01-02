const products={'1001':'Wheat and meslin','1005':'Maize or corn','1006':'Rice'};
const flows={1:'EU imports',3:'Non-EU imports'};
const periods=['2026-08','2026-09','2026-10'];
const number=v=>v.replace(/\B(?=(\d{3})+(?!\d))/g,',');
const validRow=r=>r&&periods.includes(r.period)&&Object.hasOwn(products,r.product)&&Object.hasOwn(flows,r.flow)&&/^\d+$/.test(r.reportedNetMassKg??'')&&/^\d+$/.test(r.reportedValueGBP??'')&&Number.isInteger(r.sourceRows)&&r.sourceRows>0&&Number.isInteger(r.zeroNetMassRows)&&r.zeroNetMassRows>=0&&r.zeroNetMassRows<=r.sourceRows;
export function selectUKImports(data,product,period,flow){
 if(data?.mode!=='historical_snapshot'||data.reporter!=='GB'||!Object.hasOwn(products,product)||!periods.includes(period)||![1,3].includes(flow)||!Array.isArray(data.flowsData)||!Array.isArray(data.partnersData))throw Error('Invalid UK import selection');
 const selected=r=>r.product===product&&r.period===period&&r.flow===flow;
 const totals=data.flowsData.filter(selected),rows=data.partnersData.filter(selected);
 if(totals.length!==1||!rows.length||!totals.concat(rows).every(validRow)||rows.some(r=>!Number.isInteger(r.partnerId)||r.partnerId<=0||typeof r.partner!=='string'||!r.partner.trim())||new Set(rows.map(r=>r.partnerId)).size!==rows.length)throw Error('Invalid UK import snapshot');
 const total=totals[0];
 for(const key of ['reportedNetMassKg','reportedValueGBP','sourceRows','zeroNetMassRows']){
  if(rows.reduce((n,r)=>n+BigInt(r[key]),0n)!==BigInt(total[key]))throw Error('Partner sum mismatch')
 }
 return {total,rows:rows.slice().sort((a,b)=>{const x=BigInt(b.reportedValueGBP)-BigInt(a.reportedValueGBP);return x===0n?a.partner.localeCompare(b.partner):x>0n?1:-1})}
}
if(typeof document!=='undefined'&&document.getElementById('ukImportsPanel')){
 const id=x=>document.getElementById(x),product=id('ukImportProduct'),period=id('ukImportPeriod'),flow=id('ukImportFlow'),load=id('ukImportLoad'),status=id('ukImportStatus'),table=id('ukImportTable'),body=id('ukImportRows');
 let snapshot=null,ticket=0;
 const massLabel=r=>number(r.reportedNetMassKg)+(r.zeroNetMassRows?' · partial weight*':'');
 function render(){
  try{
   const {total,rows}=selectUKImports(snapshot,product.value,period.value,Number(flow.value));body.replaceChildren();
   for(const r of rows){
    const tr=document.createElement('tr');
    for(const [label,value] of [['Trade partner',r.partner],['Reported net mass (kg)',massLabel(r)],['Reported value (GBP)',number(r.reportedValueGBP)],['Published rows',String(r.sourceRows)],['Zero-mass rows',String(r.zeroNetMassRows)]]){
      const td=document.createElement('td');td.dataset.label=label;td.textContent=value;tr.append(td)
    }body.append(tr)
   }
   id('ukImportTotal').textContent=number(total.reportedNetMassKg)+' kg'+(total.zeroNetMassRows?' (partial weight*)':'')+' · £'+number(total.reportedValueGBP)+' · '+total.sourceRows+' published records';
   status.textContent=products[product.value]+' · '+period.value+' · '+flows[flow.value]+' · '+rows.length+' reported trading partners. Historical snapshot; provider retrieval 31 Dec 2026 UTC; absent partners are not zero.';
   table.hidden=false
  }catch{body.replaceChildren();table.hidden=true;id('ukImportTotal').textContent='';status.textContent='Verified snapshot unavailable. No substitute values.'}
 }
 for(const e of [product,period,flow])e.addEventListener('change',()=>{if(snapshot)render()});
 load.addEventListener('click',async()=>{const n=++ticket;load.disabled=true;status.textContent='Loading frozen official trade snapshot…';
 try{const r=await fetch('/api/v1/uk-grain-imports',{cache:'no-store'});if(!r.ok)throw Error();const data=await r.json();if(n===ticket){snapshot=data;render()}}catch{if(n===ticket){snapshot=null;render()}}finally{if(n===ticket)load.disabled=false}
 });
}
