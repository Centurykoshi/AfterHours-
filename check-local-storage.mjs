import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createLocalAction} from './dist/public/local-action.js'
const books=JSON.parse(readFileSync('cases.json','utf8')),topics=JSON.parse(readFileSync('interviews.json','utf8'))
class MemoryStorage {
 map=new Map();blocked=false
 get length(){return this.map.size}
 key(i){return [...this.map.keys()][i]??null}
 getItem(k){return this.map.get(k)??null}
 setItem(k,v){if(this.blocked)throw Error('quota');this.map.set(k,String(v))}
}
const storage=new MemoryStorage();let lockTail=Promise.resolve()
const lock=fn=>{const t=lockTail.then(fn);lockTail=t.catch(()=>{});return t}
let action=createLocalAction({storage,lock}),checks=0
const ok=(x,msg)=>{assert.ok(x,msg);checks++},eq=(a,b,msg)=>{assert.deepEqual(a,b,msg);checks++}
eq((await action({type:'menu'})).cases.length,10)
eq((await action({type:'create',id:0,solo:false})).type,'error')
eq((await action({type:'join',code:'123ABC'})).type,'error')
for(const [id,b] of books.entries()){
 let room=await action({type:'create',id,solo:true,avatar:id%2})
 eq(room.type,'room');eq(room.solo,true);eq(room.online,false);eq(room.role,'Both case files');eq(room.pages.length,1)
 const ref={code:room.code,key:room.key}
 const send=async(type,props={})=>{const r=await action({type,index:room.pages.length-1,...ref,...props});if(r.type==='room')room=r;return r}
 const other=createLocalAction({storage,lock})
 for(let j=0;j<4;j++){
  eq(room.pages.length,j+1);eq(room.pages.at(-1).interviews.length,2)
  // Real local case play: discover actual clues, interview, correct witness,
  // record a note with receipt, solve using the exact original answer.
  for(const spot of room.pages.at(-1).spots.filter(s=>!s.found))eq((await send('find',{spot:spot.id})).type,'room')
  ok(room.pages.at(-1).spots.every(s=>s.found),'all acquired')
  for(const t of topics[id][j]){
   eq((await send('interview',{topic:t.id})).type,'room')
   eq(room.pages.at(-1).interviews.find(x=>x.id===t.id).heard,true)
   eq((await send('challenge',{topic:t.id,evidence:`${t.seat}:${t.evidenceLine}`})).type,'room')
   eq(room.pages.at(-1).interviews.find(x=>x.id===t.id).challenged,true)
  }
  const noteId=crypto.randomUUID(),text=`Case ${id} act ${j} evidence note`
  eq((await send('note',{noteId,text})).noteReceipt,{id:noteId,accepted:true})
  const saved=room.notes.length
  eq((await other({type:'note',...ref,index:j,noteId,text})).noteReceipt,{id:noteId,accepted:true})
  eq((await send('join')).notes.length,saved)
  eq((await send('note',{noteId,text:'changed'})).type,'error')
  // New JS instance simulates close/reopen using the same persistent storage.
  action=createLocalAction({storage,lock})
  room=await action({type:'join',...ref})
  ok(room.notes.some(t=>t.endsWith(text)));eq(room.pages.length,j+1)
  ok(room.pages.at(-1).interviews.every(t=>t.challenged))
  eq((await send('answer',{values:b.acts[j].answers.map(x=>x.join(' '))})).type,'room')
  ok(Array.isArray(room.pages.at(-1).answers))
  if(j<3){
   eq((await send('next')).type,'room')
   eq((await send('note',{index:j,noteId:crypto.randomUUID(),text:'stale unsent draft'})).type,'error')
   eq((await send('note',{index:j,noteId,text})).noteReceipt,{id:noteId,accepted:true})
  }
 }
 const key=storage.key(id),before=storage.getItem(key)
 storage.blocked=true
 eq((await send('note',{noteId:crypto.randomUUID(),text:'quota failure'})).type,'error')
 eq(storage.getItem(key),before)
 storage.blocked=false
 const originalNow=Date.now
 Date.now=()=>originalNow()+3*86400000
 try{eq((await send('join')).pages.length,4)}finally{Date.now=originalNow}
 // Damaged records stay intact; don't silently start over.
 storage.map.set(key,'{invalid');
 const damaged=await action({type:'join',...ref})
 eq(damaged.type,'error');eq(storage.getItem(key),'{invalid')
 storage.map.set(key,before)
}
console.log('Actual local solo original rules:',checks,'checks, 9 complete cases, 36 acts, 72 witness topics; persisted reopen, receipt retry/stale rejection and quota guard. No network or co-op.')
