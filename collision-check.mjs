import {stripTypeScriptTypes} from 'node:module';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const {vehicleBody,vehicleDistance,outsideVehicle,closestVehicleSide,safeVehicleExit,allowVehicleStep,vehiclesOverlap,vehicleTerrainClear,validTravelDestination,clearGroundSegment,canEnterVehicle}=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(readFileSync('play/vehicle-collision.ts','utf8'))).toString('base64'));
const car=vehicleBody(0,0,0)
assert(!outsideVehicle(0,0,car));assert(!outsideVehicle(2.3,0,car));assert(outsideVehicle(2.5,0,car));assert(!outsideVehicle(0,1.3,car));assert(outsideVehicle(0,1.4,car));
const rotated=vehicleBody(10,8,Math.PI/2)
assert(!outsideVehicle(10,6,rotated));assert(outsideVehicle(11.4,8,rotated));assert(!outsideVehicle(11.2,8,rotated))
assert(!allowVehicleStep(0,1.5,0,1.1,car));assert(allowVehicleStep(0,1.1,0,1.2,car));assert(!allowVehicleStep(0,1.1,0,1,car));
const corner=vehicleBody(0,0,0);assert(outsideVehicle(2.4,1.32,corner),'rounded corner is not an oversized box')
const bike=vehicleBody(0,0,0,true);assert(!outsideVehicle(0,.65,bike));assert(outsideVehicle(0,.8,bike))
const near=closestVehicleSide(car,0,1.5);assert(outsideVehicle(...near,car));assert(vehicleDistance(...near,car)<1.05);
const exit=safeVehicleExit(car,0,0,(x,z)=>z<0);assert(exit[1]<0&&outsideVehicle(...exit,car));
assert.equal(safeVehicleExit(car,0,0,()=>false),null);
for(let yaw=0;yaw<2*Math.PI;yaw+=.17){
 const b=vehicleBody(0,0,yaw);const e=safeVehicleExit(b,0,0,()=>true);assert(e&&outsideVehicle(...e,b));assert(vehicleDistance(...e,b)<.8)
}
// Test many pedestrian-sized increments toward one vehicle, then sliding around.
let z=2.4;for(let i=0;i<30;i++)if(allowVehicleStep(0,z,0,z-.1,car))z-=.1
assert(z>=1.38&&z<1.5);let x=0;for(let i=0;i<30;i++)if(allowVehicleStep(x,z,x+.1,z,car))x+=.1
assert(x>2.6);assert(allowVehicleStep(x,z,x,z-.2,car));
console.log('Vehicle collision: rotated body, car corners, bike, step clearance, sliding, safe/blocked exits passed');

const road=(x,z)=>x<3.5
assert(vehicleTerrainClear(vehicleBody(1,0,0),road))
assert(!vehicleTerrainClear(vehicleBody(1.5,0,0),road),'nose contact where old center-only test passed')
assert(vehicleTerrainClear(vehicleBody(1.5,0,Math.PI/2),road),'side fits when nose does not')
assert(vehiclesOverlap(car,vehicleBody(3.9,0,0)))
assert(!vehiclesOverlap(car,vehicleBody(4.4,0,0)))
assert(!vehiclesOverlap(car,vehicleBody(0,2.2,0)))
assert(vehiclesOverlap(car,vehicleBody(2.8,0,Math.PI/2)))
let nose=0;for(let i=0;i<50;i++)if(vehicleTerrainClear(vehicleBody(nose+.34,0,0),road))nose+=.34
assert(nose<=1.35&&nose>=1,'bounded vehicle steps prevent wall penetration')
assert.equal(validTravelDestination(NaN,0,()=>true),null)
assert.equal(validTravelDestination(30,20,()=>false),null)
assert.deepEqual(validTravelDestination(30,20,(x,z)=>x===30&&z===20),[30,20])
const fix=validTravelDestination(30,20,(x,z)=>x>30.3&&x<32)
assert(fix&&fix[0]>30.3)
console.log('PASS drive nose/side rotation, symmetric vehicle overlaps, short swept steps, valid/blocked travel destinations')

const sideCar=vehicleBody(0,0,0)
assert(canEnterVehicle(sideCar,0,1.6,()=>true))
const wall=(x,z)=>Math.abs(z-1.8)>.08
assert(!clearGroundSegment(0,2,0,1.5,wall))
assert(!canEnterVehicle(sideCar,0,2.0,wall),'car body is near but all legal doors behind wall')
assert(!canEnterVehicle(sideCar,0,0,()=>true),'cannot mount already intersecting body')
assert(!canEnterVehicle(sideCar,0,3.0,()=>true))
console.log('PASS real vehicle access approach and wall-blocked mount test')

// Entry cannot use an emergency bumper-only escape, even if the bumper is
// reachable and the actual door sides are blocked. Egress still may.
const bumperOnly=(x,z)=>Math.abs(z)<.45&&x>2.4
assert(!canEnterVehicle(sideCar,2.65,0,bumperOnly))
assert(safeVehicleExit(sideCar,0,0,bumperOnly))
const bikeEndOnly=(x,z)=>Math.abs(z)<.25&&x>1.6
assert(!canEnterVehicle(bike,1.88,0,bikeEndOnly))
assert(safeVehicleExit(bike,0,0,bikeEndOnly))
for(let yaw=0;yaw<2*Math.PI;yaw+=.13){
 const b=vehicleBody(14,11,yaw),c=Math.cos(yaw),s=Math.sin(yaw)
 const rot=(x,z)=>[14+x*c+z*s,11-x*s+z*c]
 const clear=(x,z)=>{const dx=x-14,dz=z-11;return Math.abs(dx*s+dz*c)<.45&&dx*c-dz*s>2.4}
 assert(!canEnterVehicle(b,...rot(2.65,0),clear))
 assert(canEnterVehicle(b,...rot(0,1.6),()=>true))
}
console.log('PASS bumper-only entry rejected for car/bike and rotations; emergency exits preserved')
