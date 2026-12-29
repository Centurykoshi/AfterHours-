// Remote shared objects only. Geometry matches existing world car/bike hulls.
// Scenery/traffic visibility and terrain collision remain world-client checks;
// server enforces shared owner, sequence, actual door proximity, hull bounds,
// shared hull overlap, safe exit proximity and bounded motion from accepted pose.
import {vehicleBody,vehicleDistance,outsideVehicle,vehiclesOverlap,vehicleTerrainClear,canEnterVehicle} from './game-vehicle-geometry.mjs';
const OUTDOOR=-1;
const PI=Math.PI;
export const freshVehicles=()=>[{id:1,x:-5,z:5.7,angle:PI/2,owner:null},{id:2,x:5,z:5.8,angle:1.2,owner:null},{id:3,x:0,z:7.8,angle:PI/2,owner:null}];
const yaw=a=>Math.atan2(Math.sin(a),Math.cos(a));
const inTown=(x,z)=>Number.isFinite(x)&&Number.isFinite(z)&&Math.abs(x)<=206&&Math.abs(z)<=130;
const body=v=>vehicleBody(v.x,v.z,v.angle-PI/2,v.id===2);
// Existing two-entity JSON rows (if any) can safely add the third exact
// terrain-validated spawn only when no already-moved shared hull occupies it.
const availableVehicles=v=>{if(!Array.isArray(v))return freshVehicles();if(v.some(x=>x.id===3))return v;const third=freshVehicles()[2];return v.every(other=>!vehiclesOverlap(body(third),body(other)))?[...v,third]:v;};
const footTuple=p=>Array.isArray(p)&&p.length===5&&p[0]===OUTDOOR&&p[4]===0&&inTown(p[1],p[2]);
const ownedBy=(r,i)=>r.vehicles.find(v=>v.owner===i);
const cleanPose=p=>p?[p[0],p[1],p[2],yaw(p[3]),p[4]??0]:null;
function normalize(r){
 if(!Array.isArray(r.vehicles)){
  r.vehicles=freshVehicles();r.vehicleMotionAt=[null,null,null];
  // Old remote rows had unverified local ride tuples. They never implied an
  // authoritative driver, so restore foot status instead of claiming a vehicle.
  if(Array.isArray(r.pos))r.pos=r.pos.map(p=>p?cleanPose([...p.slice(0,4),0]):null);
 }
 r.vehicles=availableVehicles(r.vehicles);
 if(!Array.isArray(r.vehicleMotionAt))r.vehicleMotionAt=[null,null,null];
 if(!Array.isArray(r.moveSeq))r.moveSeq=[-1,-1];
 if(!Array.isArray(r.movementReceipt))r.movementReceipt=[null,null];
 if(!Array.isArray(r.pos))r.pos=[null,null];
}
export function vehicleProjection(r,i){
 // No mutation on read/no-op. Old room snapshots never display phantom driver.
 const v=availableVehicles(r.vehicles);
 const peer=r.pos?.[1-i];
 const mine=r.pos?.[i];
 const fixed=(p,seat)=>{if(!p)return null;const own=v.find(x=>x.owner===seat);return own?[OUTDOOR,own.x,own.z,own.angle,own.id]:[...p.slice(0,4),0]};
 return {vehicles:v.map(x=>({id:x.id,x:x.x,z:x.z,angle:x.angle,owner:x.owner})),partner:fixed(peer,1-i),position:fixed(mine,i),...(r.movementReceipt?.[i]?{movementReceipt:r.movementReceipt[i]}:{})};
}
function clearVehicle(r,candidate){
 const b=body(candidate);return vehicleTerrainClear(b,inTown)&&r.vehicles.filter(v=>v.id!==candidate.id).every(v=>!vehiclesOverlap(b,body(v)));
}
function sweptClear(r,old,candidate){
 // Conservative sampled translation/shortest yaw between accepted poses.
 // This checks actual shared hulls along the segment, not just the endpoint;
 // client still performs continuous terrain/traffic collision locally.
 const dx=candidate.x-old.x,dz=candidate.z-old.z,da=yaw(candidate.angle-old.angle);
 const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.30),Math.ceil(Math.abs(da)/.08));
 for(let i=1;i<=steps;i++){const t=i/steps,v={...candidate,x:old.x+dx*t,z:old.z+dz*t,angle:yaw(old.angle+da*t)};if(!clearVehicle(r,v))return false;}
 return true;
}
function withinMotion(r,old,candidate,now){
 const last=r.vehicleMotionAt[old.id-1];
 if(!Number.isFinite(last))return false;
 // The actual world caps car 19 and bike 14 units/s. Allow bounded transport
 // jitter (1.75s), never an unbounded teleport after a stale/hidden client.
 const seconds=Math.min(10,Math.max(0,(now-last)/1000)+1.75);
 return Math.hypot(candidate.x-old.x,candidate.z-old.z)<=seconds*(old.id===2?14:19)+.35;
}
function updateRide(r,old,x,z,angle,now){
 const candidate={...old,x,z,angle:yaw(angle)};
 if(!inTown(x,z)||!withinMotion(r,old,candidate,now)||!sweptClear(r,old,candidate))return null;
 Object.assign(old,candidate);r.vehicleMotionAt[old.id-1]=now;return old;
}
const good={changed:true},same={changed:false},error=error=>({error});
export function applyVehicleAction(r,i,m,now){
 if(!['walk','vehicle-enter','vehicle-exit'].includes(m.type))return same;
 normalize(r);
 if(m.moveSeq<=r.moveSeq[i])return same;
 const current=ownedBy(r,i),p=cleanPose(m.pos);
 if(m.type==='vehicle-enter'){
  const target=r.vehicles.find(x=>x.id===m.vehicle);
  if(!target||target.owner!==null||current||!footTuple(p))return error('This vehicle is occupied or unavailable.');
  const b=body(target),others=r.vehicles.filter(x=>x.id!==target.id).map(body);
  if(!canEnterVehicle(b,p[1],p[2],(x,z)=>inTown(x,z)&&others.every(o=>outsideVehicle(x,z,o,.30))))return error('Approach an accessible side of the parked vehicle.');
  // The supplied foot tuple is the same newest own-seat position operation;
  // world client independently verifies terrain, line of sight and route.
  target.owner=i;r.vehicleMotionAt[target.id-1]=now;r.pos[i]=[OUTDOOR,target.x,target.z,target.angle,target.id];
 }else if(m.type==='vehicle-exit'){
  if(!current||current.id!==m.vehicle||!footTuple(p))return error('You are not driving this vehicle.');
  const [x,z,angle]=m.park,candidate={...current,x,z,angle:yaw(angle)};
  if(!inTown(x,z)||!withinMotion(r,current,candidate,now)||!sweptClear(r,current,candidate))return error('That parked position does not match the accepted vehicle movement.');
  const b=body(candidate),d=vehicleDistance(p[1],p[2],b);
  // Match the native safeVehicleExit distances (.14/.4/.72 beyond the .32
  // pedestrian radius); the client's scenery check chooses its actual point.
  if(d<.29||d>1.10||!r.vehicles.filter(v=>v.id!==current.id).every(v=>outsideVehicle(p[1],p[2],body(v),.30)))return error('There is no safe exit beside the parked vehicle.');
  Object.assign(current,candidate,{owner:null});r.vehicleMotionAt[current.id-1]=now;r.pos[i]=p;
 }else{
  if(p[0]<OUTDOOR||p[0]>16||!Number.isInteger(p[0])||p[0]===OUTDOOR&&!inTown(p[1],p[2]))return error('Invalid map position.');
  if(current){
   if(p[0]!==OUTDOOR||p[4]!==current.id)return error('Park and exit the vehicle before walking or entering an interior.');
   const moved=updateRide(r,current,p[1],p[2],p[3],now);
   if(!moved){
    // An authenticated but physically rejected newest position is acknowledged
    // atomically without moving the object. Retries cannot later apply it.
    r.moveSeq[i]=m.moveSeq;r.movementReceipt[i]={seq:m.moveSeq,accepted:false};return good;
   }
   r.pos[i]=[OUTDOOR,moved.x,moved.z,moved.angle,moved.id];
  }else{
   if(p[4]!==0)return error('Mount an available vehicle before driving.');
   r.pos[i]=p;
  }
 }
 r.moveSeq[i]=m.moveSeq;r.movementReceipt[i]=m.type==='walk'?{seq:m.moveSeq,accepted:true}:null;return good;
}
