import './build-local.mjs'
import {createServer} from 'node:http'
import {createReadStream,statSync} from 'node:fs'
import {resolve,extname,sep} from 'node:path'
const root=resolve('dist/public'),mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mp3':'audio/mpeg','.txt':'text/plain; charset=utf-8'}
createServer((req,res)=>{
 try{
  const path=new URL(req.url,'http://localhost').pathname
  if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405).end();return}
  const wanted=path==='/'?'/index.html':path==='/updates'?'/updates.html':path
  const file=resolve(root,'.'+decodeURIComponent(wanted));if(!file.startsWith(root+sep)||!statSync(file).isFile())throw Error()
  res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream','Content-Length':statSync(file).size,'Cache-Control':'no-cache'})
  if(req.method==='HEAD')res.end();else createReadStream(file).pipe(res)
 }catch{res.writeHead(404).end('Not found')}
}).listen(Number(process.env.PORT||3000),'127.0.0.1',()=>console.log('Local-only preview ready'))
