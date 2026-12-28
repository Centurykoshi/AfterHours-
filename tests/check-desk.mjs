import {createGameService,randomSeatCredential} from '../server/game-action.mjs'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const rooms=new Map()
const {processAction:run}=createGameService({
 async claimCreate({codes:[code],state,version}){const row={code,state:{...state,code},version};rooms.set(code,row);return {...row,status:'created'}},
 async load(code){return structuredClone(rooms.get(code))},
 async compareAndSwap({code,version,state}){if(rooms.get(code).version!==version)return false;rooms.set(code,{code,version:version+1,state});return true}
})
const first=await run({type:'create',id:0,solo:false,createClaim:randomSeatCredential()})
const second=await run({type:'join',code:first.code,joinClaim:randomSeatCredential()})
const act=(r,type,props={})=>run({type,index:0,code:r.code,key:r.key,caseEpoch:r.caseEpoch,...props})
const board=(r,items,present=true)=>act(r,'board',{items,present})
assert.deepEqual(first.pages[0].interviews,second.pages[0].interviews)
const clues=first.pages[0].spots.slice(0,3).map(s=>String(s.id))
assert.equal((await board(first,clues.slice(0,2))).type,'error')
for(const spot of first.pages[0].spots)await act(second,'find',{spot:spot.id})
const results=await Promise.all([board(first,clues.slice(0,2)),board(second,clues.slice(1)),board(first,[clues[0]])])
assert(results.every(r=>r.type==='room'))
const reload=await act(second,'join')
assert.equal(reload.board.links.length,2)
assert.equal((await board(second,clues.slice(0,2).reverse())).version,reload.version)
assert.equal((await board(first,clues.slice(0,2),false)).board.links.length,1)
const topics=JSON.parse(readFileSync('server/interviews.json'))[0][0]
assert(topics.length)
for(const t of topics){
 const other=t.seat===0?second:first
 await act(other,'interview',{topic:t.id})
 const s=await act(other,'challenge',{topic:t.id,evidence:t.seat+':'+t.evidenceLine})
 assert.equal(s.type,'room')
 const peer=await act(other===first?second:first,'sync')
 assert(peer.pages[0].interviews.find(e=>e.id===t.id)?.correction)
}
const a=await act(second,'switch-case',{id:9}),b=await act(first,'sync')
assert.equal(a.id,9)
assert.equal((await board(first,[clues[0]])).type,'error')
const field=(r,step,marks,recordId='blue_file_label')=>act(r,'field',{recordId,step,marks})
for(const bad of [[1,[2]],[2,[7]],[1,[],'bogus'],[2,[],'medical_brief']])assert.equal((await field(a,...bad)).type,'error')
await Promise.all([field(a,2,[2,3]),field(b,1,[5])])
const next=await act(a,'join')
assert.deepEqual(next.field.blue_file_label,{step:2,marks:[2,3,5]})
assert.equal((await act(a,'sync',{fieldRev:next.fieldRev})).field,undefined)
assert.deepEqual((await act(a,'sync',{fieldRev:next.fieldRev-1})).field,next.field)
const back=await act(b,'switch-case',{id:0})
assert.equal(back.board.links.length,1)
assert.deepEqual(back.field,{})
assert.deepEqual((await act(back,'switch-case',{id:9})).field,next.field)
console.log('Both detectives, racing links, seat recovery, shared testimony, stale cases and field merge passed')
