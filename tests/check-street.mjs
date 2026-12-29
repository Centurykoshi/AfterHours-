import assert from 'node:assert/strict'
import {freshWatch,applyWatch,sites,events,eventProblem} from '../play/watch-rules.mjs'
for(let key=0;key<8;key++){
 const s=freshWatch()
 let t=1000000
 const act=(op,value='',pos=[-1,500,500])=>applyWatch(s,{op,value,rev:s.rev},0,pos,t,()=>key/8)
 for(const kind of [6,7,8,9,0,3,4,1]){
  const credits=s.credits
  assert.ok(act('street').changed)
  assert.equal(s.event.kind,kind)
  assert.ok(act('street').error)
  const [,x,z]=sites[events[kind][1]]
  const [,options,answer]=eventProblem(s.event)
  for(const i of answer)assert.ok(options[i])
  const value=answer.join('')
  assert.ok(act('respond',value).error)
  assert.ok(act('respond',value,[-1,x,z]).changed)
  assert.equal(s.credits,credits+10)
  assert.equal(s.event,null)
  assert.ok(act('street').error)
  t+=151000
 }
 assert.equal(s.calls,8)
}
console.log('Street call checks passed for 64 scenes, locations, payouts and cooldowns')
