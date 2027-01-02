import {mkdir,readFile,writeFile,copyFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import {admin1Index} from './src/public/admin1-index.js';
await mkdir('dist/server',{recursive:true});
await mkdir('dist/admin1',{recursive:true});
const land=JSON.parse(await readFile('data/ne_110m_land.geojson','utf8'));
const point=([x,y])=>((x+180)/360*1000).toFixed(2)+','+((90-y)/180*500).toFixed(2);
const paths=land.features.flatMap(({geometry:g})=>(g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[]).map(poly=>poly.map(ring=>'M'+ring.map(point).join('L')+'Z').join(' '))).map(d=>'<path d="'+d+'"/>').join('');
const landSvg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 500" fill="#555555" stroke="#999999" stroke-width="0.7" fill-rule="evenodd">'+paths+'</svg>';
const types={'uk-imports.js':'text/javascript; charset=utf-8','mandi-import.js':'text/javascript; charset=utf-8','monthly-imports.js':'text/javascript; charset=utf-8','world-pop-food.js':'text/javascript; charset=utf-8','world-pop-food.css':'text/css; charset=utf-8','index.html':'text/html; charset=utf-8','map.html':'text/html; charset=utf-8','map-page.js':'text/javascript; charset=utf-8','map-page.css':'text/css; charset=utf-8','map-insights.js':'text/javascript; charset=utf-8','map-crop-reference.json':'application/json; charset=utf-8','source-status.js':'text/javascript; charset=utf-8','robots.txt':'text/plain; charset=utf-8','sitemap.xml':'application/xml; charset=utf-8','style.css':'text/css; charset=utf-8','theme-monochrome.css':'text/css; charset=utf-8','editorial.css':'text/css; charset=utf-8','app.js':'text/javascript; charset=utf-8','gap.js':'text/javascript; charset=utf-8','history.js':'text/javascript; charset=utf-8','map.js':'text/javascript; charset=utf-8','subregion.js':'text/javascript; charset=utf-8','evidence-csv.js':'text/javascript; charset=utf-8','admin1-explorer.js':'text/javascript; charset=utf-8','admin1-index.js':'text/javascript; charset=utf-8','admin1-explorer.css':'text/css; charset=utf-8','world-map.js':'text/javascript; charset=utf-8','world-map-data.js':'text/javascript; charset=utf-8','world-map-subdivisions.js':'text/javascript; charset=utf-8','world-map.css':'text/css; charset=utf-8','refresh-controller.js':'text/javascript; charset=utf-8','price-refresh-adapter.js':'text/javascript; charset=utf-8'};
for(const code of Object.keys(admin1Index))types['admin1/'+code+'.json']='application/json; charset=utf-8';
// Sites server-backed builds require a self-contained Worker. Store country geometry
// independently compressed inside that Worker and decode only the requested asset.
// Keep ordinary dist files unchanged for local/static tests and source verification.
const assets={};for(const [name,type] of Object.entries(types)){
 const body=await readFile('src/public/'+name,'utf8');
 const gzip=name.startsWith('admin1/')?gzipSync(Buffer.from(body),{level:9}):null;
 assets['/'+name]=gzip?{type,gzip:gzip.toString('base64'),etag:'W/\"sha256-'+admin1Index[name.split('/').at(-1).replace('.json','')].sha256+'\"'}:{type,body};
 await copyFile('src/public/'+name,'dist/'+name)
}
assets['/land.svg']={type:'image/svg+xml',body:landSvg};await writeFile('dist/land.svg',landSvg);
const consumerCoverage=JSON.parse(await readFile('data/consumer-coverage-2026-12.json','utf8'));
const wdi=JSON.parse(await readFile('data/wdi-context-2026-12.json','utf8'));
const production=JSON.parse(await readFile('data/production-qcl.json','utf8'));
const wfp=JSON.parse(await readFile('data/wfp-prices-2026-12.json','utf8'));
const worldPopFood=JSON.parse(await readFile('data/world-pop-food.json','utf8'));
const fbs=JSON.parse(await readFile('data/fbs-2026-12.json','utf8'));
const wasde=JSON.parse(await readFile('data/wasde-2026-12.json','utf8'));
const evidenceCSVSource=(await readFile('src/public/evidence-csv.js','utf8')).replaceAll('export function ','function ');
const ukImports=JSON.parse(await readFile('data/hmrc-grain-imports-2026-12.json','utf8'));
const monthlyImports=JSON.parse(await readFile('data/eurostat-monthly-imports-2026-12.json','utf8'));
const core=(await readFile('src/server/index.js','utf8')).replace("import ukImportsData from '../../data/hmrc-grain-imports-2026-12.json' with {type:'json'};",'const ukImportsData = '+JSON.stringify(ukImports)+';').replace("import monthlyImportsData from '../../data/eurostat-monthly-imports-2026-12.json' with {type:'json'};",'const monthlyImportsData = '+JSON.stringify(monthlyImports)+';').replace("import consumerCoverageData from '../../data/consumer-coverage-2026-12.json' with {type:'json'};",'const consumerCoverageData = '+JSON.stringify(consumerCoverage)+';').replace("import wdiData from '../../data/wdi-context-2026-12.json' with {type:'json'};",'const wdiData = '+JSON.stringify(wdi)+';').replace("import wfpData from '../../data/wfp-prices-2026-12.json' with {type:'json'};",'const wfpData = '+JSON.stringify(wfp)+';').replace("import worldPopFoodData from '../../data/world-pop-food.json' with {type:'json'};",'const worldPopFoodData = '+JSON.stringify(worldPopFood)+';').replace("import fbsData from '../../data/fbs-2026-12.json' with {type:'json'};",'const fbsData = '+JSON.stringify(fbs)+';').replace("import wasdeData from '../../data/wasde-2026-12.json' with {type:'json'};",'const wasdeData = '+JSON.stringify(wasde)+';').replace("import {evidenceCSV,safeCSVCell} from '../public/evidence-csv.js';\nexport {evidenceCSV};",evidenceCSVSource).replace("import productionData from '../../data/production-qcl.json' with {type:'json'};", 'const productionData = '+JSON.stringify(production)+';');
const staticRouter = `
function unpackGeometry(encoded){
 const str=atob(encoded),bytes=new Uint8Array(str.length);
 for(let i=0;i<str.length;i++)bytes[i]=str.charCodeAt(i);
 return new Response(bytes).body.pipeThrough(new DecompressionStream("gzip"));
}
function matchingTag(condition,etag){
 const weak=x=>x.startsWith("W/")?x.slice(2):x;
 return Boolean(condition?.split(",").some(x=>{const tag=x.trim();return tag==="*"||weak(tag)===weak(etag)}));
}
export default {async fetch(request,env){
 const path=new URL(request.url).pathname;
 if(path.startsWith("/api/"))return apiWorker.fetch(request,env);
 const file=assets[path==="/"?"/index.html":path==="/map"||path==="/map/"?"/map.html":path];
 if(!file)return new Response("Not found",{status:404});
 const headers={"content-type":file.type,"x-content-type-options":"nosniff","content-security-policy":"default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'self'"};
 if(file.gzip){
  headers["cache-control"]="public, max-age=300, must-revalidate";headers.etag=file.etag;
  if((request.method==="GET"||request.method==="HEAD")&&matchingTag(request.headers.get("if-none-match"),file.etag))return new Response(null,{status:304,headers});
  return new Response(request.method==="HEAD"?null:unpackGeometry(file.gzip),{headers});
 }
 return new Response(file.body,{headers});
}};
`;
await writeFile('dist/server/index.js',core.replace('export default {async fetch','const apiWorker = {async fetch')+'\nconst assets = '+JSON.stringify(assets)+';\n'+staticRouter);
