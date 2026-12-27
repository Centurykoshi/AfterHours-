import assert from 'node:assert/strict'
import {createGameService,randomSeatCredential} from '../server/game-action.mjs'
import {createLocalAction} from '../dist/public/local-action.js'
import {newStories} from '../server/case-library.mjs'
const rows=new Map()
const {processAction}=createGameService({
 async claimCreate(r){const row={...r,status:'created',code:r.state.code};rows.set(row.code,row);return row},
 async load(code){return rows.get(code)},
 async compareAndSwap(r){if(rows.get(r.code).version!==r.version)return false;rows.set(r.code,{...r,version:r.version+1});return true}
})
const storage={get length(){return 0},getItem:k=>rows.get(k)??null,setItem:(k,v)=>rows.set(k,v)}
const local=()=>createLocalAction({storage,lock:f=>f()})
for(const solo of [true,false]){
 let call=solo?local():processAction
 const menu=await call({type:'menu'})
 assert.equal(menu.cases.length,13)
 assert(menu.cases.every((c,i)=>c.id===i&&c.category&&!c.acts))
 let room=await call({type:'create',id:0,solo,...solo?{}:{createClaim:randomSeatCredential()}})
 const {code,key}=room
 const guest=solo?null:await call({type:'join',code,joinClaim:randomSeatCredential()})
 const run=async(type,args={},seat=key)=>{
  const result=await call({type,index:room.pages.length-1,code,key:seat,caseEpoch:room.caseEpoch,...args})
  if(result.type==='room'&&seat===key)room=result
  return result
 }
 const change=async id=>{
  const r=await run('switch-case',{id})
  assert.equal(r.id,id,r.message)
  assert.equal(r.code,code);assert.equal(r.key,key)
  if(guest)assert.equal((await run('sync',{},guest.key)).id,id)
 }
 if(guest)assert.equal((await run('switch-case',{id:9},guest.key)).type,'error')
 await run('find',{spot:room.pages[0].spots[0].id})
 await run('note',{text:'first clue',noteId:crypto.randomUUID()})
 const notes=room.notes
 await change(9)
 assert(room.story);assert.equal(room.notes.length,0)
 await run('murder-examine',{recordId:'medical_brief',area:0,marker:0})
 await run('murder-record',{recordId:'medical_brief',detail:'record'})
 assert.equal(room.story.records.length,1)
 for(const [i,story] of newStories.entries()){
  await change(10+i)
  assert.equal(room.title,story.title)
  assert.equal((await run('find',{spot:0,caseEpoch:0})).type,'error')
  for(const [j,act] of story.acts.entries()){
   const p=room.pages[j]
   assert.equal(p.answers,undefined)
   for(const s of p.spots)await run('find',{spot:s.id})
   const values=act.answers.map(([v],k)=>{assert(p.choices[k].options.includes(v));return v})
   assert.equal((await run('answer',{values:['wrong']})).type,'error')
   await run('answer',{values})
   assert.deepEqual(room.pages[j].answers,values)
   if(j<3){if(guest)await run('next',{},guest.key);await run('next')}
  }
 }
 if(solo)call=local()
 await change(9);assert.equal(room.story.records.length,1)
 await change(0);assert.equal(room.pages[0].evidenceCount,1);assert.deepEqual(room.notes,notes)
 await change(10);assert(room.pages[3].answers)
 console.log('All new chapters, switching, restore and stale actions passed',solo?'solo':'duo')
}
