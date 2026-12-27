import './build.mjs'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const worker=(await import('./dist/server/index.js')).default
const sql=new DatabaseSync(':memory:')
sql.exec(readFileSync('drizzle/0000_rooms.sql','utf8'))
const DB={prepare:q=>({bind:(...a)=>({run:()=>({meta:sql.prepare(q).run(...a)}),first:()=>sql.prepare(q).get(...a)})})}
const call=async(type,m={})=>(await worker.fetch(new Request('http://localhost/action',{method:'POST',body:JSON.stringify({type,...m})}),{DB})).json()
const cases=JSON.parse(readFileSync('cases.json','utf8'))
let checks=0
function test(ok){assert.ok(ok);checks++}
for(let id=0;id<cases.length;id++){
 const owner=await call('create',{id,solo:false,avatar:0}),a={code:owner.code,key:owner.key,index:0}
 const [one,two]=await Promise.all([call('join',{code:a.code}),call('join',{code:a.code})])
 const joined=[one,two].find(r=>r.type==='room'),denied=[one,two].find(r=>r.type==='error')
 test(joined?.seat===1&&!!denied)
 const b={code:a.code,key:joined.key,index:0}
 test((await call('sync',{...a,key:'invalid-key'})).type==='error')
 test((await call('join',a)).key===a.key)
 test((await call('join',b)).key===b.key)
 const A=(await call('sync',a)).pages[0],B=(await call('sync',b)).pages[0]
 const list=x=>x.spots.map(s=>s.id)
 test(!list(A).some(x=>list(B).includes(x)))
 // Caller cannot reveal the other detective's clues, even by guessing identifiers.
 const before=(await call('sync',a)).points
 await call('find',{...a,spot:list(B)[0]})
 test((await call('sync',a)).points===before)
 // Race exactly the same find: point increase only once and both clients see it.
 const first=list(A)[0]
 await Promise.all([call('find',{...a,spot:first}),call('find',{...a,spot:first})])
 test((await call('sync',a)).points===before+5)
 // Race two seats with real distinct clues + messages. Existing optimistic
 // compare-and-swap should not overwrite either detective's progress.
 for(const [i,s] of A.spots.entries()) if(i>0)await Promise.all([call('find',{...a,spot:s.id}),call('find',{...b,spot:B.spots[i % B.spots.length].id})])
 for(const s of B.spots)await call('find',{...b,spot:s.id})
 await Promise.all([call('note',{...a,text:'Alpha timeline'}),call('note',{...b,text:'Bravo witness'})])
 const aa=await call('sync',a),bb=await call('sync',b)
 test(aa.pages[0].spots.every(s=>s.found));test(bb.pages[0].spots.every(s=>s.found))
 test(aa.notes.includes('A · Alpha timeline')&&aa.notes.includes('B · Bravo witness'))
 test(aa.points===5*(A.spots.length+B.spots.length))
 // A solve is idempotent, stored in shared room, and next act waits for both seats.
 const values=cases[id].acts[0].answers.map(x=>x.join(' '))
 await Promise.all([call('answer',{...a,values}),call('answer',{...b,values})])
 const solved=await call('sync',a)
 test(!!solved.pages[0].answers&&solved.points===aa.points+100)
 await call('next',a);test((await call('sync',b)).pages.length===1)
 await call('next',b);test((await call('sync',a)).pages.length===2)
 const newly=(await call('sync',a)).points
 await call('find',{...a,spot:first});test((await call('sync',a)).points===newly)
 const reconnect=await call('join',b);test(reconnect.pages.length===2&&reconnect.notes.length===2&&reconnect.avatar===joined.avatar)
 sql.prepare('UPDATE rooms SET expires=? WHERE code=?').run(0,a.code)
 test((await call('sync',a)).type==='error')
}
console.log('PASS '+checks+' authoritative room integrity checks across 9 mysteries; duplicate action, racing writes, unauthorized/cross-seat access, shared progression, reconnect, expired rooms')
