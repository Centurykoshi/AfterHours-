import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import {bikeStep,vehicleBody,vehicleTerrainClear,vehiclesOverlap} from '../dist/public/vehicle-collision.js'
import {processAction} from '../dist/public/local-rules.js'
const read=p=>readFileSync(new URL('../dist/public/'+p,import.meta.url),'utf8')
const parked=vehicleBody(0,2.45,0)
const clear=(x,z,h)=>{
 const bike=vehicleBody(x,z,h-Math.PI/2,true)
 return !vehiclesOverlap(bike,parked)&&vehicleTerrainClear(bike,(a,b)=>Math.abs(a)<(b>0?.49:4)&&b<1.38)
}
let p={x:0,z:0,yaw:0,speed:0}
function drive(dx,dz,n){
 for(let k=0;k<n;k++){
  p=bikeStep(p.x,p.z,p.yaw,p.speed,dx,dz,1/60,clear)
  assert(clear(p.x,p.z,p.yaw))
 }
}
drive(0,1,90)
assert(p.z<.055)
drive(0,-1,60)
assert(p.z< -2)
drive(1,0,45)
assert(p.x>0)
p={x:0,z:0,yaw:0,speed:0}
drive(1,0,60)
assert(p.z<-.6)
console.log('Blocked nose, reversing, narrow steering and parked car checks passed')
const src=read('client.js')
const elements={},env={storyLocation:(r,id)=>r.story.locations.find(l=>l.id===id),escapeText:String,show:(kind,s)=>env.html=s,fx:()=>{},$:id=>elements[id]??={},current:()=>env.room.pages.at(-1),mapData:()=>({p:{x:0,z:0}}),navigationPins:()=>[]}
vm.runInNewContext(src.slice(src.indexOf('const chapterPrompts='),src.indexOf('function categoryOptions')),env)
const db={prepare(){return {bind(){return {run(){return {meta:{changes:1}}}}}}}}
for(let id=0;id<13;id++){
 env.room=await processAction(db,{type:'create',id,solo:true})
 env.pocketHint()
 assert.match(env.html,/Free hint/)
 assert(!env.html.includes('undefined'))
 if(id===9)assert.match(env.html,/Cinema side office/)
 if(id>9)for(let i=1;i<4;i++){
  env.room.pages.push(env.current())
  env.pocketHint()
  assert(!env.html.includes('undefined'))
 }
}
console.log('Hints available across all 13 cases and 12 new chapters')
const counts={samples:0,plays:0},control={setAttribute(){},addEventListener(){}}
const param={setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}}
const part=()=>({connect:n=>n,start:()=>counts.plays++,frequency:param,gain:param,Q:{}})
const context={currentTime:1,sampleRate:44100,createBuffer(){counts.samples++;return {getChannelData:()=>new Float32Array(15876)}},createBufferSource:part,createBiquadFilter:part,createGain:part}
const audio={localStorage:{},Audio:class{},AudioContext:class{constructor(){return context}},document:{getElementById:()=>control,addEventListener(){}}}
vm.runInNewContext(read('audio.js').replaceAll('export function','function'),audio)
audio.begin()
for(const kind of ['paper','stamp','pencil']){context.currentTime++;audio.fx(kind)}
assert.equal(counts.samples,1);assert.equal(counts.plays,7)
vm.runInNewContext('enabled=false',audio);context.currentTime++;audio.fx('paper')
assert.equal(counts.plays,7)
console.log('Paper sounds use one buffer and obey mute')
