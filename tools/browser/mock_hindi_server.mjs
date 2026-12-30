// Test-only isolated local fixture. Calls to any public provider are intercepted.
import {createServer} from 'node:http';
import worker from '../../dist/server/index.js';
const titles=['स्\u200dनीकर्स &amp; गेहूँ','चावल की कीमत','कुर्ती और दुपट्टा','चावला','दिमाग खाना','जूतेवाला'];
const rss='<rss><channel><link>https://trends.google.com/trending/rss?geo=IN</link>'+titles.map(t=>'<item><title>'+t+'</title><ht:approx_traffic>1,000+</ht:approx_traffic><pubDate>'+new Date(Date.now()-60000).toUTCString()+'</pubDate></item>').join('')+'</channel></rss>';
globalThis.fetch=async url=>{
 const u=String(url);
 if(u==='https://trends.google.com/trending/rss?geo=IN')return new Response(rss);
 return new Response('',{status:503}); // no external traffic
};
const port=Number(process.env.PORT??18898);
createServer(async(req,res)=>{try{const r=await worker.fetch(new Request('http://localhost:'+port+req.url,{method:req.method}));res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()))}catch{res.writeHead(500);res.end('Internal error')}}).listen(port,'127.0.0.1');
