import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {admin1Index} from '../src/public/admin1-index.js';
import worker from '../dist/server/index.js';
test('packed country geometry yields exact original bytes over Worker API without encoding ambiguity',async()=>{
 const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
 for(const [code,meta] of Object.entries(admin1Index)){
  const res=await worker.fetch(new Request('https://example.test/admin1/'+code+'.json'));
  assert.equal(res.status,200);assert.match(res.headers.get('content-type'),/application\/json/);
  assert.equal(res.headers.get('content-encoding'),null);
  const bytes=Buffer.from(await res.arrayBuffer());
  assert.equal(bytes.length,meta.length);assert.equal(digest(bytes),meta.sha256);
  assert.deepEqual(bytes,readFileSync(new URL('../dist/admin1/'+code+'.json',import.meta.url)));
 }
});
test('packed Worker retains allowed static, API and missing routes',async()=>{
 for(const path of ['/','/app.js','/world-map.js','/land.svg','/api/v1/catalog','/api/v1/wdi-context?country=AF']){
  const r=await worker.fetch(new Request('https://example.test'+path));assert.equal(r.status,200);assert.ok((await r.arrayBuffer()).byteLength>0)
 }
 for(const path of ['/admin1/BV.json','/admin1/__proto__.json','/admin1/IN.json.bak','/admin1/../admin1/BV.json'])assert.equal((await worker.fetch(new Request('https://example.test'+path))).status,404);
});
test('packed map revalidation is bounded and never changes exact bytes or caches API evidence',async()=>{
 const url='https://example.test/admin1/CA.json',initial=await worker.fetch(new Request(url));
 const tag=initial.headers.get('etag');assert.equal(tag,'W/"sha256-'+admin1Index.CA.sha256+'"');
 assert.equal(initial.headers.get('cache-control'),'public, max-age=300, must-revalidate');
 await initial.arrayBuffer();
 for(const match of [tag,tag.slice(2),'*','"other", '+tag]){
  const r=await worker.fetch(new Request(url,{headers:{'if-none-match':match}}));assert.equal(r.status,304);assert.equal((await r.arrayBuffer()).byteLength,0);
 }
 const mismatch=await worker.fetch(new Request(url,{headers:{'if-none-match':'"other"'}}));assert.equal(mismatch.status,200);assert.equal((await mismatch.arrayBuffer()).byteLength,admin1Index.CA.length);
 const head=await worker.fetch(new Request(url,{method:'HEAD'}));assert.equal(head.status,200);assert.equal((await head.arrayBuffer()).byteLength,0);
 const api=await worker.fetch(new Request('https://example.test/api/v1/catalog'));assert.equal(api.headers.get('cache-control'),'no-store');
});
test('public discovery metadata routes use exact canonical public URL and do not expose API crawler index',async()=>{
 const root='https://trendatlas-litil.buddingart256.chatgpt.site/';
 const html=await worker.fetch(new Request(root));assert.equal(html.status,200);assert.equal(html.headers.get('x-robots-tag'),null);const body=await html.text();
 assert.match(body,/<title>TrendAtlas Observatory — Global Product &amp; Market Evidence<\/title>/);
 assert.ok(body.includes('<link rel="canonical" href="'+root+'">'));assert.ok(body.includes('property="og:url" content="'+root+'"'));assert.match(body,/name="twitter:card" content="summary"/);
 const robots=await worker.fetch(new Request(root+'robots.txt'));assert.equal(robots.status,200);assert.match(robots.headers.get('content-type'),/text\/plain/);
 assert.equal(await robots.text(),'User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: '+root+'sitemap.xml\n');
 const sitemap=await worker.fetch(new Request(root+'sitemap.xml'));assert.equal(sitemap.status,200);assert.match(sitemap.headers.get('content-type'),/application\/xml/);
 const xml=await sitemap.text();assert.ok(xml.includes('<loc>'+root+'</loc>'));assert.ok(xml.includes('<loc>'+root+'map</loc>'));assert.equal((xml.match(/<loc>/g)??[]).length,2);
});
