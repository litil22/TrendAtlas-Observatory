// Local-only India wholesale grain price import. No upload, no inferred quantities.
const header='state,district,market,commodity,variety,grade,arrival date,min price,max price,modal price';
const grain=/^(?:wheat|maize|paddy(?:\(common\)|\(fine\/superfine\/grade a\))?|rice|bajra(?:\(pearl millet\/cumbu\))?|kodo millet(?:\(varagu\))?|barley|jowar(?:\(sorghum\))?|ragi(?:\(finger millet\))?)$/i;
const normalize=s=>s.trim().replace(/^\uFEFF/,'').toLowerCase().replace(/_x0020_| x0020 |_/g,' ').replace(/\s+/g,' ');
function parseCSV(text){
 const rows=[];let row=[],field='',quoted=false,closed=false;
 for(let i=0;i<text.length;i++){
  const c=text[i];if(quoted){if(c==='"'){if(text[i+1]==='"'){field+='"';i++}else{quoted=false;closed=true}}else field+=c;continue}
  if(closed&&c!==','&&c!=='\r'&&c!=='\n')throw Error('Unexpected character after quoted cell');
  if(c==='"'){if(field||closed)throw Error('Unexpected quote');quoted=true;continue}
  if(c===','||c==='\r'||c==='\n'){row.push(field);field='';closed=false;if(c!==','){if(c==='\r'&&text[i+1]==='\n')i++;if(row.some(v=>v.trim()))rows.push(row);row=[]}}else field+=c;
 }
 if(quoted)throw Error('Unclosed quote');row.push(field);if(row.some(v=>v.trim()))rows.push(row);return rows;
}
export function parseMandi(text){
 if(typeof text!=='string'||text.length>500000)throw Error('Use a CSV below 500 KB');
 const rows=parseCSV(text.replace(/^\uFEFF/,'')),cols=rows.shift()?.map(normalize);
 if(cols?.join(',')!==header)throw Error('Expected the ten official market-price columns; see file format.');
 if(!rows.length||rows.length>2000)throw Error('Provide 1–2,000 grain rows.');
 const seen=new Set(),out=[];
 for(const [i,r] of rows.entries()){
  const [state,district,market,commodity,variety,grade,rawDate,min,max,modal]=r.map(x=>x.trim());
  const invalid=()=>Error('Invalid or duplicate grain price row '+(i+2));
  if(r.length!==10||[state,district,market,commodity,variety,grade].some(v=>!v||v.length>160||/[\x00-\x1f\x7f]/.test(v))||!grain.test(commodity))throw invalid();
  const m=rawDate?.match(/^(\d{2})\/(\d{2})\/(\d{4})$/),date=m?m[3]+'-'+m[2]+'-'+m[1]:rawDate;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)throw invalid();
  if([min,max,modal].some(v=>!/^\d{1,9}(?:\.\d{1,4})?$/.test(v)||Number(v)<=0)||Number(min)>Number(modal)||Number(modal)>Number(max))throw invalid();
  const key=JSON.stringify([state,district,market,commodity,variety,grade,date].map(x=>x.toLowerCase()));
  if(seen.has(key))throw invalid();seen.add(key);
  out.push({state,district,market,commodity,variety,grade,date,min,max,modal,currency:'INR',unit:'quintal',priceType:'Wholesale'});
 }
 return out;
}
export function mandiSelection(rows,state='',product=''){
 return rows.filter(r=>(!state||r.state===state)&&(!product||r.commodity===product));
}
if(typeof document!=='undefined'&&document.getElementById('mandiPanel')){
 const id=x=>document.getElementById(x),status=id('mandiStatus'),file=id('mandiFile'),state=id('mandiState'),product=id('mandiProduct'),table=id('mandiTable'),body=id('mandiRows'),clear=id('mandiClear');
 let rows=[],revision=0;
 const fill=(el,values,label)=>{el.replaceChildren(new Option(label,''));for(const v of [...new Set(values)].sort((a,b)=>a.localeCompare(b)))el.append(new Option(v,v))};
 function render(){
  body.replaceChildren();
  const shown=mandiSelection(rows,state.value,product.value);
  for(const r of shown){const tr=document.createElement('tr');for(const [label,val] of [['State',r.state],['District',r.district],['Market',r.market],['Commodity',r.commodity],['Variety',r.variety],['Grade',r.grade],['Arrival date',r.date],['Min (₹/q)',r.min],['Max (₹/q)',r.max],['Modal (₹/q)',r.modal]]){const td=document.createElement('td');td.dataset.label=label;td.textContent=val;tr.append(td)}body.append(tr)}
  table.hidden=!shown.length;status.textContent=rows.length?shown.length+' of '+rows.length+' local rows · user-provided, not independently verified. No stock or demand inferred.':'No local market-price data imported.';
 }
 function reset(){rows=[];fill(state,[],'All states');fill(product,[],'All grains');state.disabled=product.disabled=clear.disabled=true;render()}
 state.addEventListener('change',render);product.addEventListener('change',render);
 clear.addEventListener('click',()=>{revision++;file.value='';reset()});
 file.addEventListener('change',async()=>{const current=++revision;reset();const f=file.files?.[0];if(!f)return;if(f.size>500000){status.textContent='File exceeds 500 KB; no data imported.';return}
  status.textContent='Reading CSV locally…';try{const parsed=parseMandi(await f.text());if(current!==revision)return;rows=parsed;fill(state,rows.map(r=>r.state),'All states');fill(product,rows.map(r=>r.commodity),'All grains');state.disabled=product.disabled=clear.disabled=false;render()}catch(e){if(current===revision){reset();status.textContent=e.message+' No data imported.'}}
 });
 reset();
}
