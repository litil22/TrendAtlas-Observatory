// An explicit normalized user export. Relative interest is not volume or demand.
export function parseSubregions(text,{country,query,period},validCountries){
 if(!validCountries.includes(country)||!query.trim()||query.length>120||!period.trim()||period.length>120)throw Error('Choose country and provide query and period');
 if(typeof text!=='string'||text.length>100000)throw Error('CSV must be below 100 KB');
 let lines=text.trim().split(/\r?\n/);if(lines.shift()?.replace(/^\uFEFF/,'').trim().toLowerCase()!=='region,interest')throw Error('Use normalized header region,interest');
 if(!lines.length||lines.length>500)throw Error('Provide 1–500 region rows');
 const seen=new Set();return lines.map((line,i)=>{const m=line.match(/^(?:"((?:[^"]|"")*)"|([^,"]+)),(.*)$/);if(!m)throw Error('Invalid row '+(i+2));const region=(m[1]?.replaceAll('""','"')??m[2]).trim(),raw=m[3].trim().replace(/^"(.*)"$/,'$1'),key=region.toLocaleLowerCase();if(!region||region.length>120||seen.has(key)||!(raw===''||raw==='<1'||/^(?:0|[1-9]\d?|100)$/.test(raw)))throw Error('Invalid or duplicate region on row '+(i+2));seen.add(key);return {region,interest:raw===''?null:raw==='<1'?'<1':Number(raw)}})
}
