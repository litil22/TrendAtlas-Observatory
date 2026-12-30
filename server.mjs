import {createServer} from 'node:http';
import worker from './dist/server/index.js';
const port=Number(process.env.PORT??8080);
createServer(async(req,res)=>{try{const r=await worker.fetch(new Request('http://localhost:'+port+req.url,{method:req.method}));res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()))}catch{res.writeHead(500);res.end('Internal error')}}).listen(port,'127.0.0.1',()=>console.log('TrendAtlas at http://127.0.0.1:'+port));
