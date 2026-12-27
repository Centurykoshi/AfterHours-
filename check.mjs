import './build.mjs'
import {createServer} from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
const worker=(await import('./dist/server/index.js')).default
const sql=new DatabaseSync(':memory:')
sql.exec(readFileSync('drizzle/0000_rooms.sql','utf8'))
const DB={prepare:q=>({bind:(...a)=>({run:()=>({meta:sql.prepare(q).run(...a)}),first:()=>sql.prepare(q).get(...a)})})}
import assert from 'node:assert/strict'
const call=async(type,m={})=>(await worker.fetch(new Request('http://localhost/action',{method:'POST',body:JSON.stringify({type,...m})}),{DB})).json()
const books=JSON.parse(readFileSync('cases.json','utf8'))
for(const solo of [true,false])for(const [id,b] of books.entries()){
 let a=await call('create',{id,solo}),x={key:a.key,code:a.code},y
 if(!solo){const r=await call('join',{code:a.code});y={key:r.key,code:a.code};assert(r.pages[0].spots.every(s=>!s.lines.length));assert.equal((await call('sync',x)).online,true)}
 else assert(a.pages[0].spots.some(s=>s.seat===1))
 for(const [index,act] of b.acts.entries()){
 assert(!a.pages[index].answers)
 assert.equal((await call('answer',{...x,index,values:['wrong']})).type,'error')
 for(const user of solo?[x]:[x,y]){
 const page=(await call('sync',user)).pages[index]
 assert(!page.spots.some(s=>s.lines.length))
 for(const s of page.spots)await call('find',{...user,index,spot:s.id})
 const lines=(await call('sync',user)).pages[index].spots.flatMap(t=>t.lines)
 assert.deepEqual(lines.sort(),(solo?act.clues.flat():act.clues[user===x?0:1].slice()).sort())
 }
 a=await call('answer',{...x,index,values:act.answers.map(t=>t.join(' '))})
 assert(a.pages[index].answers)
 if(index<3){a=await call('next',{...x,index});if(!solo)a=await call('next',{...y,index})}
 }
 console.log('pass',id,solo)
}
let handler,reply
globalThis.WebSocketPair=class{constructor(){return [{},{accept(){},addEventListener(k,f){handler=f},send(m){reply=JSON.parse(m)}}]}}
const alice=await call('create',{id:8,avatar:1}),bob=await call('join',{code:alice.code})
assert.equal(bob.avatar,0)
const Native=Response
globalThis.Response=class{constructor(_,opts){assert.equal(opts.status,101)}}
try{await worker.fetch(new Request('http://localhost/sync',{headers:{upgrade:'websocket'}}),{DB})}finally{globalThis.Response=Native}
const ws=async(r,type,extra={})=>{await handler({data:JSON.stringify({type,key:r.key,code:r.code,index:0,...extra})});return reply}
const pos=[-1,184,-98,.7,1]
await ws(alice,'walk',{pos})
assert.deepEqual((await ws(bob,'sync')).partner,pos)
assert.equal((await ws(bob,'sync')).avatar,0)
for(const name of ['quay','door','broadcast']){
 const res=await worker.fetch(new Request('http://localhost/'+name+'.mp3'),{DB})
 assert.equal(res.headers.get('content-type'),'audio/mpeg')
 assert.equal((await res.arrayBuffer()).byteLength,readFileSync('play/'+name+'.mp3').length)
}
console.log('WebSocket handler, positions, avatars and audio passed')
for(const [id,b] of books.entries()){
 const r=await call('create',{id,solo:true})
 for(const [i,a] of b.acts.entries()){
 const x={key:r.key,code:r.code,index:i}
 const p=(await call('sync',x)).pages[i]
 for(const [k,ans] of a.answers.entries()){
 assert.equal(ans.length,p.choices[k].count)
 assert.equal(ans.length,new Set(ans).size)
 assert(ans.every(w=>p.choices[k].options.includes(w)))
 }
 for(const s of p.spots)await call('find',{...x,spot:s.id})
 const result=await call('answer',{...x,values:a.answers.map(xs=>xs.join(' '))})
 assert(result.points>=100*(i+1))
 if(i<3)await call('next',x)
 }
}
console.log('All case selections and scores verified')
const patch=await worker.fetch(new Request('http://localhost/updates'),{DB})
assert(patch.headers.get('content-type').includes('text/html'))
assert.equal((await patch.text()).split('type="checkbox"').length-1,100)
const venueModule=await worker.fetch(new Request('http://localhost/venues.js'),{DB})
const {venues}=await import('data:text/javascript;base64,'+Buffer.from(await venueModule.text()).toString('base64'))
assert.equal(new Set(venues.map(v=>v.id)).size,10)
assert.equal(new Set(venues.flatMap(v=>v.items)).size,100)
assert(venues.every(v=>v.stations.length===4))
console.log('Venue and checklist data passed')

const lightingModule=await worker.fetch(new Request('http://localhost/lighting.js'),{DB})
const lightingSource=(await lightingModule.text()).replace("'three'",JSON.stringify(new URL('./play/three.module.js',import.meta.url).href))
const {shadeSoftware}=await import('data:text/javascript;base64,'+Buffer.from(lightingSource).toString('base64'))
for(const mode of ['balanced','high']){
 const z=new Float32Array(33*33),p=new Uint8ClampedArray(z.length*4).fill(255)
 const center=16*33+16
 const shade=()=>shadeSoftware(p,z,33,33,10,{ao:1,sss:1,mode})
 shade()
 assert.equal(p[4*center],255)
 z[center+3]=.4
 shade()
 assert(p[4*center]<255)
 z.fill(0)
 for(const alpha of [64,166]){
 p.fill(255)
 const dark=()=>p.set([0,0,0,alpha],center*4)
 dark();shade()
 assert.equal(p[center*4],0)
 dark();p[4*(center+1)+3]=alpha;z[center+1]=2;shade()
 assert.equal(p[center*4],0)
 z.fill(0);dark();p[4*(center+1)+3]=alpha;shade()
 const [r,g,b,a]=p.slice(center*4,center*4+4)
 assert.equal(a,255)
 assert(alpha===64?r>g&&g>b:g>r&&r>b)
 }
}
console.log('Occlusion, scattering profiles and edge isolation passed')
