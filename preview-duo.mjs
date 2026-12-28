// Run with npm run preview:duo. State expires on shutdown.
// Bind locally unless the isolated preview host explicitly opts in.
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {rehearsal} from './tests/duo-store.mjs'
const {voice,action}=await rehearsal()
const mime={html:'text/html; charset=utf-8',js:'text/javascript',mjs:'text/javascript',mp3:'audio/mpeg',txt:'text/plain'}
const files=new URL('./dist/public/',import.meta.url)
const server=createServer(async(req,res)=>{
 try{
  const origin=(req.headers['x-forwarded-proto']==='https'?'https':'http')+'://'+req.headers.host
  const path=new URL(req.url,origin).pathname
  if(req.method==='POST'&&(path==='/api/action'||path==='/api/voice')){
   let size=0;const parts=[]
   for await(const part of req){
    if((size+=part.length)>18000){res.writeHead(413);res.end();return}
    parts.push(part)
   }
   const request=new Request(origin+path,{method:'POST',headers:req.headers,body:Buffer.concat(parts)})
   const response=await (path==='/api/voice'?voice:action)(request)
   res.writeHead(response.status,Object.fromEntries(response.headers));res.end(await response.text());return
  }
  const file=path==='/'?'index.html':path==='/updates'?'updates.html':path.slice(1)
  if(!/^(?:(?:voices|sfx)\/)?[A-Za-z0-9_.-]+$/.test(file)||!Object.hasOwn(mime,file.split('.').pop())||!['GET','HEAD'].includes(req.method))throw Error()
  let data=await readFile(new URL(file,files))
  if(file==='index.html')data=Buffer.from(data.toString().replace('Solo saves locally. Invite a partner by room code.','Test room · Duo progress expires when this preview stops.'))
  res.writeHead(200,{'content-type':mime[file.split('.').pop()],'x-content-type-options':'nosniff','cache-control':'no-cache'})
  res.end(data)
 }catch{res.writeHead(404);res.end()}
})
server.listen(3000,process.env.DUO_PREVIEW_HOST||'127.0.0.1',()=>console.log('Disposable duo preview listening on :3000'))
