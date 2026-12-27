import {stripTypeScriptTypes} from 'node:module';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const {vehicleBody,vehicleDistance,outsideVehicle,closestVehicleSide,safeVehicleExit,allowVehicleStep}=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(readFileSync('play/vehicle-collision.ts','utf8'))).toString('base64'));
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
