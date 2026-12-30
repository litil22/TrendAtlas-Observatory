export function parseGap(text,validCountries){
 if(typeof text!=='string'||text.length>200000)throw Error('CSV must be below 200 KB');
 const records=[];let row=[],field='',quoted=false,closed=false;
 for(let i=0;i<text.length;i++){const c=text[i];if(quoted){if(c==='"'){if(text[i+1]==='"'){field+='"';i++}else{quoted=false;closed=true}}else field+=c;continue}
 if(closed&&c!==','&&c!=='\n'&&c!=='\r')throw Error('Unexpected character after quoted field');
 if(c==='"'){if(field||closed)throw Error('Unexpected quote');quoted=true;continue}
 if(c===','||c==='\n'||c==='\r'){row.push(field);field='';closed=false;if(c!==','){if(c==='\r'&&text[i+1]==='\n')i++;if(row.some(x=>x.trim()))records.push(row);row=[]}}else field+=c}
 if(quoted)throw Error('Unclosed quote');row.push(field);if(row.some(x=>x.trim()))records.push(row);
 const header=records.shift()?.map(x=>x.trim().replace(/^\uFEFF/,''));if(header?.join(',')!=='country,product,period,unit,demand,supply')throw Error('Required header: country,product,period,unit,demand,supply');
 if(!records.length||records.length>1000)throw Error('Provide 1–1000 aggregate rows');
 let seen=new Set();return records.map((r,i)=>{if(r.length!==6)throw Error('Invalid field count on row '+(i+2));const [country,product,period,unit,demand,supply]=r.map(x=>x.trim());let key=JSON.stringify([country,product.toLowerCase(),period,unit]);let d=Number(demand),s=Number(supply),date=period.length===7?period+'-01':period;
 if(!validCountries.includes(country)||!product||product.length>120||!/^\d{4}-(0[1-9]|1[0-2])(?:-(0[1-9]|[12][0-9]|3[01]))?$/.test(period)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||!['units','kg'].includes(unit)||!/^\d+(?:\.\d+)?$/.test(demand)||!/^\d+(?:\.\d+)?$/.test(supply)||!Number.isFinite(d)||!Number.isFinite(s)||d>1e12||s>1e12||seen.has(key))throw Error('Malformed or duplicate aggregate row '+(i+2));seen.add(key);return {country,product,period,unit,demand:d,supply:s,gap:Math.max(0,d-s)}})
}
