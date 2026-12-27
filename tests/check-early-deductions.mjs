import assert from 'node:assert/strict'
import {books} from '../server/game-rules.mjs'
import {createGameService,randomSeatCredential} from '../server/game-action.mjs'
const rows=new Map()
const {processAction}=createGameService({
 async claimCreate(r){let row={...r,status:'created',code:r.state.code};rows.set(row.code,row);return row},
 async load(code){return rows.get(code)},
 async compareAndSwap(r){if(rows.get(r.code).version!==r.version)return false;rows.set(r.code,{...r,version:r.version+1});return true}
},{allowSolo:true})
for(const mode of ['solo','host','guest','split']){
 const solo=mode==='solo'
 let total=0,required=0
 for(const [id,b] of books.entries()){
  const x=await processAction({type:'create',id,solo,createClaim:randomSeatCredential()})
  const seats=solo?[x]:[x,await processAction({type:'join',code:x.code,joinClaim:randomSeatCredential()})]
  for(const [index,act] of b.acts.entries()){
   const run=(u,type,args={})=>processAction({code:u.code,key:u.key,index,type,...args})
   const values=act.answers.map(v=>v.join(' '))
   const page=(await run(x,'sync')).pages[index]
   const counts=act.clues.map(c=>Math.min(6,c.length))
   const target=solo?Math.round(page.spots.length*.45):counts.reduce((sum,n)=>sum+Math.round(n*.45),0)
   total+=page.spots.length
   required+=target
   assert.equal(page.evidenceTarget,target)
   assert.equal(page.evidenceCount,0)
   assert.equal(new Set(page.spots.map(s=>s.id)).size,page.spots.length)
   const submitter=mode==='host'?seats[1]:x
   for(const [k,s] of page.spots.slice().reverse().slice(0,target).entries()){
    const collector=seats[mode==='guest'?1:mode==='split'?k%2:0]
    assert.equal((await run(submitter,'answer',{values})).type,'error')
    const filed=await run(collector,'find',{spot:s.id})
    const replay=await run(submitter,'find',{spot:s.id})
    assert.equal(replay.points,filed.points)
    for(const u of seats){
     const p=(await run(u,'sync')).pages[index]
     assert.equal(p.evidenceCount,k+1)
     assert.equal(p.leadsLeft,target-k-1)
     assert.equal(p.spots.find(t=>t.id===s.id).foundBy,collector.seat)
     assert(p.spots.every(t=>t.found||!t.lines.length))
    }
   }
   assert.equal((await run(x,'answer',{values:['wrong']})).type,'error')
   const before=await run(x,'sync')
   const solved=await run(submitter,'answer',{values})
   assert(solved.pages[index].answers)
   assert.equal(solved.points,before.points+100)
   if(index<3)for(const u of seats)await run(u,'next')
  }
 }
 console.log({mode,total,required})
}
