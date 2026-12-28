import {createGameService,randomSeatCredential} from '../server/game-action.mjs'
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
import {freshWatch,applyWatch,watchView,puzzle,address,sites,jobs,events,eventProblem,target,inks,cuts,routes} from '../play/watch-rules.mjs'
let s=freshWatch(),clock=1000000,seed=9
const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
const pos=i=>[-1,...sites[i].slice(1),0,0]
function doIt(op,v='',site=0,bad=false){
 const rev=s.rev,before=JSON.stringify(s)
 const r=applyWatch(s,{op,value:String(v),rev},rev%2,Array.isArray(site)?site:pos(site),clock,rand)
 if(bad){assert.ok(r.error,op);assert.equal(JSON.stringify(s),before)}
 else{assert.ok(r.changed,op+' '+r.error);assert.equal(s.rev,rev+1)}
 assert.ok(!('secret' in watchView(s)))
}
for(let i=0;i<64;i++){
 const j=i%4
 doIt('open',j)
 const f=s.file
 assert.equal(new Set(f.badges).size,4)
 doIt('open',3,0,true)
 doIt('read','',0,true)
 if(j===0){
  while(!f.lost)doIt('read','x',jobs[j].site)
  doIt('secure','',jobs[j].site,true)
 }else doIt('secure','',jobs[j].site)
 doIt('read',puzzle(f).answer,f.lost?1:jobs[j].site)
 const talk=op=>doIt(op,0,address(f,0))
 talk('press');talk('press');talk('ask');assert.ok(!f.cut)
 talk('rapport');talk('ask');assert.ok(f.cut)
 doIt('trace','',4);assert.ok(f.traced)
 doIt('auction',f.key%4,9)
 const who=f.badges.indexOf(inks.indexOf(f.ink)+2*cuts.indexOf(f.cut))
 if(j%2)doIt('confront',who,address(f,who))
 else doIt('route',String((f.key*7+13)%100).padStart(2,'0'),6)
 const answer=''+who+jobs[j].methods.indexOf(f.motive)+routes.indexOf(f.route)
 const wrong=(who+1)%4+answer.slice(1)
 doIt('accuse',wrong);doIt('accuse',wrong,0,true)
 doIt('accuse',answer);assert.equal(f.closed,'solved')
}
assert.equal(s.wins,64);assert.equal(s.files.length,12)
doIt('final','2143',11);assert.ok(s.final)
doIt('final','2143',11,true)
const seen=new Set()
for(let i=0;i<60;i++){
 doIt('dispatch');const e=s.event,site=events[e.kind][1]
 seen.add(e.kind);doIt('respond','9',site);doIt('respond',eventProblem(e)[2].join(''),site)
}
assert.equal(seen.size,6);assert.equal(s.calls,60)
doIt('adopt','Dog',10);doIt('adopt','Cat',10,true)
for(const v of ['feed','play','feed','play'])doIt('care',v,11)
for(let i=0;i<4;i++){doIt('decor',i,11);doIt('decor',i,11)}
assert.equal(s.owned.length,4);assert.equal(s.wear.length,0)
doIt('cast','',10);doIt('reel','',10);assert.equal(s.best,0)
doIt('cast','',10);clock+=s.game.bite+200;doIt('reel','',10);assert.ok(s.best)
doIt('deal','',9);doIt('pairs','00000000',9,true)
doIt('pairs',Object.keys(s.game.cards).sort((a,b)=>s.game.cards[a]-s.game.cards[b]).join(''),9)
assert.equal(s.arcade,1)
doIt('open',1);doIt('search','',10);assert.ok(s.file.cut)
doIt('shelve');doIt('open',2);doIt('tail');clock+=60000;doIt('track')
assert.equal(s.file.tail,null);doIt('tail')
for(let i=0;i<4;i++){
 clock+=2600;const {x,z}=target(s.file.tail,clock)
 doIt('track','',[-1,x-8,z,0,0])
}
assert.ok(s.file.tailDone&&s.file.route&&s.file.cut)
const issue=(r,op,value,rev)=>act(r,'watch',{op,value,rev})
const start=await issue(first,'open','1',0)
assert.equal(start.watchRev,1);assert.ok(!start.watch.secret)
const race=await Promise.all([issue(first,'mark','1',1),issue(second,'rule','3',1)])
assert.equal(race.filter(x=>x.type==='room').length,1)
const joined=await act(second,'join')
assert.equal(joined.watchRev,2);assert.deepEqual(joined.watch,(await act(first,'sync')).watch)
assert.equal((await act(second,'sync',{watchRev:2})).watch,undefined)
assert.equal((await issue(second,'dispatch','',2)).watchRev,3)
assert.equal((await act(first,'join')).watchRev,3)
assert.equal((await act(first,"switch-case",{id:2,caseEpoch:0})).watchRev,3)
console.log('Night Watch passed: 64 investigations, 60 calls, archive, downtime, pursuit, two-seat race and reconnect')
