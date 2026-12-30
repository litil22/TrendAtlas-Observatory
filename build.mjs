import {mkdir,readFile,writeFile,copyFile} from 'node:fs/promises';
await mkdir('dist/server',{recursive:true});
const land=JSON.parse(await readFile('data/ne_110m_land.geojson','utf8'));
const point=([x,y])=>((x+180)/360*1000).toFixed(2)+','+((90-y)/180*500).toFixed(2);
const paths=land.features.flatMap(({geometry:g})=>(g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[]).map(poly=>poly.map(ring=>'M'+ring.map(point).join('L')+'Z').join(' '))).map(d=>'<path d="'+d+'"/>').join('');
const landSvg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 500" fill="#203949" stroke="#385367" stroke-width="0.7" fill-rule="evenodd">'+paths+'</svg>';
const types={'index.html':'text/html; charset=utf-8','style.css':'text/css; charset=utf-8','app.js':'text/javascript; charset=utf-8','gap.js':'text/javascript; charset=utf-8','history.js':'text/javascript; charset=utf-8','map.js':'text/javascript; charset=utf-8','subregion.js':'text/javascript; charset=utf-8','evidence-csv.js':'text/javascript; charset=utf-8'};
const assets={};for(const [name,type] of Object.entries(types)){const body=await readFile('src/public/'+name,'utf8');assets['/'+name]={type,body};await copyFile('src/public/'+name,'dist/'+name)}
assets['/land.svg']={type:'image/svg+xml',body:landSvg};await writeFile('dist/land.svg',landSvg);
const production=JSON.parse(await readFile('data/production-qcl.json','utf8'));
const wfp=JSON.parse(await readFile('data/wfp-prices-2026-12.json','utf8'));
const wasde=JSON.parse(await readFile('data/wasde-2026-12.json','utf8'));
const evidenceCSVSource=(await readFile('src/public/evidence-csv.js','utf8')).replaceAll('export function ','function ');
const core=(await readFile('src/server/index.js','utf8')).replace("import wfpData from '../../data/wfp-prices-2026-12.json' with {type:'json'};",'const wfpData = '+JSON.stringify(wfp)+';').replace("import wasdeData from '../../data/wasde-2026-12.json' with {type:'json'};",'const wasdeData = '+JSON.stringify(wasde)+';').replace("import {evidenceCSV,safeCSVCell} from '../public/evidence-csv.js';\nexport {evidenceCSV};",evidenceCSVSource).replace("import productionData from '../../data/production-qcl.json' with {type:'json'};", 'const productionData = '+JSON.stringify(production)+';');
await writeFile('dist/server/index.js',core.replace('export default {async fetch','const apiWorker = {async fetch')+'\nconst assets = '+JSON.stringify(assets)+';\nexport default {async fetch(request,env){const path=new URL(request.url).pathname;if(path.startsWith("/api/"))return apiWorker.fetch(request,env);const file=assets[path==="/"?"/index.html":path];return file?new Response(file.body,{headers:{"content-type":file.type,"x-content-type-options":"nosniff","content-security-policy":"default-src \'self\'; style-src \'self\' \'unsafe-inline\'; object-src \'none\'; base-uri \'self\'"}}):new Response("Not found",{status:404})}};\n');
