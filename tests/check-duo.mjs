import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {rehearsal} from './duo-store.mjs'
import {randomSeatCredential} from '../server/game-action.mjs'
const {voice,action,db}=await rehearsal()
async function post(fn,m){
 const res=await fn(new Request('https://preview.invalid/api/'+(fn===voice?'voice':'action'),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(m)}))
 return res.json()
}
const a=await post(action,{type:'create',id:9,solo:false,createClaim:randomSeatCredential()})
const b=await post(action,{type:'join',code:a.code,joinClaim:randomSeatCredential()})
const tokens=[randomUUID(),randomUUID()]
const call=(r,op,extra={})=>post(voice,{code:a.code,key:r.key,type:'call',op,token:tokens[r.seat],to:tokens[1-r.seat],relay:true,...extra})
assert.equal((await call(a,'join')).type,'call')
assert.equal((await call(b,'join')).peer.token,tokens[0])
assert.equal((await call(a,'read')).peer.token,tokens[1])
const frames=[{seq:1,data:'A'.repeat(3224),nonce:'B'.repeat(16)}]
assert.deepEqual((await call(a,'frames',{frames})).frames,[])
assert.deepEqual((await call(b,'frames',{frames})).frames,frames)
await call(b,'leave')
assert.equal((await call(a,'read')).peer,null)
assert.equal((await call({...a,key:randomSeatCredential()},'read')).type,'error')
await db.close()
console.log('Room creation, voice signaling, relay envelope, leave and seat checks passed')
