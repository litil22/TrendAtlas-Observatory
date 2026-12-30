import {createServer} from 'node:http';
import {configFrom,loadEvidence,createGateway} from './gateway.mjs';
try{
  const port=8765;
  const gw=createGateway({config:configFrom(),evidence:loadEvidence(),port});
  const server=createServer(async(req,res)=>{
    const send=r=>{res.writeHead(r.status,r.headers);res.end(r.body);};
    try{
      const blocked=gw.preflight(req.method,req.headers);if(blocked){send(blocked);return;}
      const length=req.headers['content-length'];if(length&&(!/^\d+$/.test(length)||Number(length)>2048)){send(gw.err(413,'Body too large'));return;}
      let total=0;const chunks=[];
      for await(const chunk of req){total+=chunk.length;if(total>2048){send(gw.err(413,'Body too large'));return;}chunks.push(chunk);}
      send(await gw.handle({method:req.method,path:req.url,headers:req.headers,body:Buffer.concat(chunks).toString('utf8')}));
    }catch{if(!res.headersSent)send(gw.err(500,'Local request failed'));else res.destroy();}
  });
  server.requestTimeout=10000;server.headersTimeout=5000;server.maxHeadersCount=40;
  server.listen(port,'127.0.0.1',()=>console.log('Local sample: '+gw.origin));
  server.on('error',()=>{console.error('Local server failed');process.exitCode=1;});
}catch{console.error('Local configuration or evidence check failed');process.exitCode=1;}
