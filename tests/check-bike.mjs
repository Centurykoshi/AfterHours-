import {readFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import * as T from '../dist/public/three.module.js'
const src=file=>readFileSync(new URL('../dist/public/'+file+'.js',import.meta.url),'utf8')
const create=Function('T',src('vehicle-visuals').replace(/^import .*$/m,'').replaceAll('export function','function')+'\nreturn createBikeVisual')(T)
const world=src('world')
const {groundBike,tyreSurface}=Function(world.slice(world.indexOf('function tyreSurface'),world.indexOf('function seatRider'))+';return {groundBike,tyreSurface}')()
const bike=create('#912727',false),r={x:0,z:3,angle:Math.PI/2}
const {wheels,contacts}=bike.userData
assert.equal(wheels.length,2)
let gap=0
function sample(){
 bike.position.set(r.x,groundBike(bike,r,1/60),r.z)
 bike.rotation.y=r.angle-Math.PI/2
 bike.updateMatrixWorld(true)
 for(const [i,w] of wheels.entries()){
  const box=new T.Box3().setFromObject(w,true)
  const point=contacts[i].getWorldPosition(new T.Vector3())
  const y=tyreSurface(point.x,point.z)
  assert(Math.abs(point.y-y-.004)<.001)
  gap=Math.max(gap,Math.abs(box.min.y-y))
 }
}
sample()
for(let j=0;j<90;j++){r.x+=.08;sample()}
assert(Math.abs(wheels[0].rotation.z+7.2/.43)<.001)
const stopped=wheels[0].rotation.z
sample()
assert.equal(wheels[0].rotation.z,stopped)
for(let j=0;j<100;j++){
 r.angle+=.022;r.x+=Math.sin(r.angle)*.12;r.z+=Math.cos(r.angle)*.12;sample()
}
assert(bike.userData.lean<-.1)
console.log('Maximum tire clearance or penetration',gap)
assert(gap<.013)
