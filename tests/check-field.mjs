import {createGameService,randomSeatCredential} from '../server/game-action.mjs'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {stripTypeScriptTypes} from 'node:module'
const source=stripTypeScriptTypes(readFileSync('play/field.ts','utf8'))
const {profile,cm,fieldBook}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))
const c=JSON.parse(readFileSync('murder-case.json','utf8'))
const rooms=new Map()
const {processAction:run}=createGameService({
 async claimCreate({codes:[code],state,version}){const row={code,state:{...state,code},version};rooms.set(code,row);return {...row,status:'created'}},
 async load(code){return structuredClone(rooms.get(code))},
 async compareAndSwap({code,version,state}){if(rooms.get(code).version!==version)return false;rooms.set(code,{code,version:version+1,state});return true}
})
const a=await run({type:'create',id:9,solo:false,createClaim:randomSeatCredential()})
const b=await run({type:'join',code:a.code,joinClaim:randomSeatCredential()})
const call=({code,key},type,props={})=>run({code,key,type,index:0,...props})
assert.equal(b.seat,1)
assert.equal(a.story.resources.length,c.records.length)
assert.equal(b.story.resources.length,c.records.length)
assert.equal(cm({x:144,y:25},{x:624,y:25}),24)
assert.equal(profile('blue_file_label').steps,2)
assert.notEqual(fieldBook(a),fieldBook({...a,caseEpoch:2}))
let total=0
for(const e of c.records){
 if(e.kind!=='testimony')assert(profile(e.id))
 const req={recordId:e.id,area:c.locations.find(l=>l.id===e.location).area,...(e.person?{person:e.person}:{marker:e.marker})}
 const partner=e.seat===0?b:a
 assert.equal((await call(partner,'murder-examine',{...req,area:99})).type,'error')
 const seen=await call(partner,'murder-examine',req)
 assert(seen.story.inspections.some(r=>r.id===e.id))
 const replies=await Promise.all([a,b].map(u=>call(u,'murder-record',{recordId:e.id,detail:e.detailAnswer||'record'})))
 total+=5
 for(const reply of replies){assert.equal(reply.points,total);assert(reply.story.records.some(x=>x.shared&&x.id===e.id))}
}
assert.equal((await call(a,'sync')).story.records.length,c.records.length)
console.log('Both seats share every source. Concurrent filing awards once for',total/5,'records.')
