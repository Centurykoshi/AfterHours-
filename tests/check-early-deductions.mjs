import assert from 'node:assert/strict'
import {books} from '../server/game-rules.mjs'
import {createGameService,randomSeatCredential} from '../server/game-action.mjs'
const rows=new Map()
const {processAction}=createGameService({
 async claimCreate(r){let row={...r,status:'created',code:r.state.code};rows.set(row.code,row);return row},
 async load(code){return rows.get(code)},
 async compareAndSwap(r){if(rows.get(r.code).version!==r.version)return false;rows.set(r.code,{...r,version:r.version+1});return true}
},{allowSolo:true})
for(const solo of [true,false]){
 let total=0,required=0
 for(const [id,b] of books.entries()){
  const x=await processAction({type:'create',id,solo,createClaim:randomSeatCredential()})
  const seats=solo?[x]:[x,await processAction({type:'join',code:x.code,joinClaim:randomSeatCredential()})]
  for(const [index,act] of b.acts.entries()){
   const run=(u,type,args={})=>processAction({code:u.code,key:u.key,index,type,...args})
   const values=act.answers.map(v=>v.join(' '))
   for(const u of seats){
    const page=(await run(u,'sync')).pages[index]
    total+=page.spots.length
    required+=page.leadsLeft
    assert(page.leadsLeft>0 && page.leadsLeft<page.spots.length)
    for(const s of page.spots.slice(0,page.leadsLeft)){
     assert.equal((await run(x,'answer',{values})).type,'error')
     assert.equal((await run(u,'find',{spot:s.id})).type,'room')
    }
    if(!solo)assert.equal((await run(seats[1-u.seat],'sync')).pages[index].sharedClues.length,page.leadsLeft)
   }
   assert.equal((await run(x,'answer',{values:['wrong']})).type,'error')
   const before=await run(x,'sync')
   const solved=await run(x,'answer',{values})
   assert(solved.pages[index].answers)
   assert.equal(solved.points,before.points+100)
   if(index<3)for(const u of seats)await run(u,'next')
  }
 }
 console.log({solo,total,required})
}
