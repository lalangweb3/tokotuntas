import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Store } from './store.js'; import { TokoTuntas } from './agent.js'; import { CATALOG } from './catalog.js';
const root=path.dirname(fileURLToPath(import.meta.url))+'/..';
const store=new Store(process.env.TOKOTUNTAS_DB||root+'/data/db.json');
const agent=new TokoTuntas(store,{traceFile:root+'/data/traces.jsonl'});
const json=(res,code,obj)=>{res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify(obj,null,2));};
const body=req=>new Promise(r=>{let d='';req.on('data',c=>d+=c);req.on('end',()=>r(d?JSON.parse(d):{}));});
http.createServer(async(req,res)=>{
  try{
    if(req.url==='/'||req.url==='/index.html'){res.writeHead(200,{'Content-Type':'text/html'});return res.end(fs.readFileSync(root+'/public/index.html'));}
    if(req.url==='/api/catalog') return json(res,200,CATALOG);
    if(req.url==='/api/orders'&&req.method==='GET') return json(res,200,Object.values(store.data.orders));
    if(req.url==='/api/traces') return json(res,200,store.data.traces.slice(-100));
    if(req.url==='/api/order'&&req.method==='POST'){const b=await body(req);return json(res,200,await agent.receive(b.phone||'6281200000000',b.text||''));}
    let m=req.url.match(/^\/api\/order\/([\w-]+)\/(approve|reject|resume)$/);
    if(m&&req.method==='POST'){const b=await body(req);
      if(m[2]==='approve') return json(res,200,await agent.approve(m[1],b));
      if(m[2]==='reject') return json(res,200,await agent.reject(m[1],b.note||''));
      return json(res,200,await agent.process(m[1]));}
    json(res,404,{error:'not found'});
  }catch(e){ json(res,500,{error:String(e.message||e)}); }
}).listen(process.env.PORT||3000,()=>console.log('TokoTuntas demo http://localhost:'+(process.env.PORT||3000)));
