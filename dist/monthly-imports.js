const byId=id=>document.getElementById(id);
const countries={"AT":"Austria","BE":"Belgium","BG":"Bulgaria","HR":"Croatia","CY":"Cyprus","CZ":"Czechia","DK":"Denmark","EE":"Estonia","FI":"Finland","FR":"France","DE":"Germany","GR":"Greece","HU":"Hungary","IE":"Ireland","IT":"Italy","LV":"Latvia","LT":"Lithuania","LU":"Luxembourg","MT":"Malta","NL":"Netherlands","PL":"Poland","PT":"Portugal","RO":"Romania","SK":"Slovakia","SI":"Slovenia","ES":"Spain","SE":"Sweden"};
const products={'1001':'Wheat and meslin','1005':'Maize or corn','1006':'Rice'};
const formatQuantity=value=>{if(value===null)return 'Unavailable';const [whole,decimal]=value.split('.');return whole.replace(/\B(?=(\d{3})+(?!\d))/g,',')+(decimal===undefined?'':'.'+decimal)};
export function selectedImportRows(data,country,product){
 if(!Object.hasOwn(countries,country)||!Object.hasOwn(products,product)||data?.mode!=='historical_snapshot'||!Array.isArray(data.rows))throw new Error('Invalid historical import selection');
 const rows=data.rows.filter(r=>r.country===country&&r.product===product);
 if(rows.length!==4||new Set(rows.map(r=>r.period)).size!==4||
 rows.some(r=>!/^2026-(08|09|10|11)$/.test(r.period)||!['source_published','not_reported','flagged_withheld'].includes(r.status)||(r.status==='source_published'? !/^\d+(\.\d+)?$/.test(r.tonnes??'')||!/^\d+(\.\d+)?$/.test(r.sourceQuantity100kg??''):r.tonnes!==null||r.sourceQuantity100kg!==null)))throw new Error('Invalid monthly import records');
 return rows.sort((a,b)=>a.period.localeCompare(b.period));
}
if(typeof document!=='undefined'&&byId('monthlyImportsPanel')){
 const geo=byId('monthlyImportCountry'), product=byId('monthlyImportProduct'), status=byId('monthlyImportStatus'), table=byId('monthlyImportRows'), load=byId('monthlyImportLoad');
 for(const [code,label] of Object.entries(countries)){const o=document.createElement('option');o.value=code;o.textContent=label;geo.append(o)}
 for(const [code,label] of Object.entries(products)){const o=document.createElement('option');o.value=code;o.textContent=label+' (HS '+code+')';product.append(o)}
 let snapshot=null,serial=0;
 function render(){
  try {
   const rows=selectedImportRows(snapshot,geo.value,product.value);
   table.replaceChildren();
   for(const row of rows){
    const tr=document.createElement('tr');
    for(const [label,value] of [['Month',row.period],['Original quantity (100 kg)',formatQuantity(row.sourceQuantity100kg)],['Metric tonnes (÷10)',formatQuantity(row.tonnes)],['Status',row.status==='source_published'?'Source published · no status flag supplied':row.status==='flagged_withheld'?'Source flag: withheld':'Not reported']]){
     const td=document.createElement('td');td.dataset.label=label;td.textContent=value;tr.append(td);
    }table.append(tr);
   }
   status.textContent=snapshot.countries[geo.value]+' · '+products[product.value]+' · '+rows.filter(r=>r.status==='source_published').length+' of 4 months reported. Provider update: '+snapshot.source.updatedAt.slice(0,10)+' · Retrieved: '+snapshot.source.retrievedAt.slice(0,10)+' UTC'+'. Historical, not live.';
   byId('monthlyImportTable').hidden=false;
  }catch{table.replaceChildren();byId('monthlyImportTable').hidden=true;status.textContent='No verified import snapshot available. No substitute values.'}
 }
 function selectionChanged(){if(snapshot)render()}
 geo.addEventListener('change',selectionChanged);product.addEventListener('change',selectionChanged);
 load.addEventListener('click',async()=>{const id=++serial;load.disabled=true;status.textContent='Loading the included historical snapshot…';try{const resp=await fetch('/api/v1/monthly-imports',{cache:'no-store'});if(!resp.ok)throw new Error('Unavailable');const data=await resp.json();if(id!==serial)return;snapshot=data;render()}catch{if(id===serial){snapshot=null;render()}}finally{if(id===serial)load.disabled=false}});
 const selected=new URLSearchParams(location.search).get('country');
 geo.value=Object.hasOwn(countries,selected)?selected:'DE';
}
