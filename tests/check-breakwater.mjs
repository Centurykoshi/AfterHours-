import assert from 'node:assert/strict'
import {freshWatch,applyWatch,sites} from '../play/watch-rules.mjs'
import {fresh,next,fight} from '../play/career-rules.mjs'
for(const duo of [false,true]){
 const s=freshWatch()
 function act(value,i=10,seat=0,now=1){
  const [,x,z]=sites[i]
  return applyWatch(s,{op:'bw',value,rev:s.rev},seat,[-1,x,z,0,0],now,()=>0,duo)
 }
 assert.ok(act('pond',4).error)
 act('pond')
 if(duo)assert.ok(act('stall',14).error)
 act('stall',14,+duo)
 assert.ok(act('1').error)
 act('0');act(duo?'push':'listen',4)
 assert.ok(act(duo?'log':'print',4).error)
 act(duo?'print':'log',4)
 for(const v of '01232031')act(v)
 act('clock',5)
 if(duo){
  assert.ok(act('post',6).error)
  act('post',6,1,95000);assert.equal(s.bw.stage,5);act('clock',5,0,96000)
 }else act('post',6)
 act(duo?'press':'seal')
 assert.equal(s.bw.stage,7);assert.equal(s.credits,duo?125:80)
 assert.ok(act('press').error)
}
const game=fresh()
next(game,'angle',0)
assert.throws(()=>next(game,'pump'))
assert.throws(()=>next(game,'land','123'))
next(game,'land','9'.repeat(20))
assert.equal(game.catches,0)
next(game,'angle',1)
let log=''
while(log.length<20)log+=fight(game,game.round,log).tension<.42?'9':'0'
next(game,'land',log)
assert.equal(game.catches,1)
console.log('Breakwater solo, duo, timed relays, rewards and live fishing passed')
