import './build.mjs'
import {createServer} from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
const worker=(await import('./dist/server/index.js')).default
const sql=new DatabaseSync(':memory:')
sql.exec(readFileSync('drizzle/0000_rooms.sql','utf8'))
const DB={prepare:q=>({bind:(...a)=>({run:()=>({meta:sql.prepare(q).run(...a)}),first:()=>sql.prepare(q).get(...a)})})}
createServer(async(req,res)=>{
 let body='';for await(const part of req)body+=part
 const response=await worker.fetch(new Request('http://localhost'+req.url,{method:req.method,body:body||undefined}),{DB})
 res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()))
}).listen(Number(process.env.PORT||3000),'0.0.0.0')
