import assert from 'node:assert/strict'
import {driveStep,drivetrain} from '../play/vehicle-collision.ts'
for(const model of ['moto','racer','tour','sedan','estate','coupe']){
 for(const hz of [60,90,120]){
  const run=(d,t,g,s=0,b=false,wet=false)=>{
   for(let i=0;i<Math.round(t*hz);i++)driveStep(d,model,g,s,b,wet,1/hz)
  }
  const d=drivetrain()
  run(d,.5,0,1)
  assert.ok(d.yawRate===0&&d.speed===0)
  run(d,1,1)
  assert.ok(d.speed>4&&d.speed<12)
  const start=d.speed
  run(d,.5,0,-1)
  assert.ok(d.speed>start*.55&&d.speed<start&&d.yawRate<0)
  run(d,1,0,0,true)
  assert.equal(d.speed,0)
  run(d,1,-1,1)
  assert.ok(d.speed<0&&d.yawRate<0)
  run(d,4,1)
  const wet={...d}
  run(d,.25,0,0,true)
  run(wet,.25,0,0,true,true)
  assert.ok(wet.speed>d.speed)
  run(d,2,-1)
  assert.ok(d.speed<0)
 }
}
console.log('Driving checks passed across six models at three simulation rates')
