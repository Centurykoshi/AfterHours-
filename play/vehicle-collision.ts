// Ground-plane collision dimensions follow the visible car/bike model axes:
// car x +/-2.135, z +/-1.05 (tyres/mirrors); motorcycle x +/-1.31, z +/-.46.
// Positive world yaw is Three.js Y rotation, car local X is forward.
export const pedestrianRadius=.32
export function vehicleBody(x,z,yaw,bike=false){
 return {x,z,yaw,halfLength:bike?1.32:2.15,halfWidth:bike?.47:1.06}
}
function local(p,q,b){
 const dx=p-b.x,dz=q-b.z,c=Math.cos(b.yaw),s=Math.sin(b.yaw)
 return {x:dx*c-dz*s,z:dx*s+dz*c}
}
// Positive outside, negative inside, Euclidean at corners. A person can walk
// around a car's long ends instead of hitting a large invisible circle.
export function vehicleDistance(x,z,b){
 const v=local(x,z,b),a=Math.abs(v.x)-b.halfLength,c=Math.abs(v.z)-b.halfWidth
 return Math.hypot(Math.max(a,0),Math.max(c,0))+Math.min(Math.max(a,c),0)
}
export function outsideVehicle(x,z,b,r=pedestrianRadius){return vehicleDistance(x,z,b)>=r}
export function closestVehicleSide(b,x,z,r=pedestrianRadius){
 const q=local(x,z,b)
 const side=q.z<0?-1:1
 return worldPoint(b,Math.max(-b.halfLength*.7,Math.min(b.halfLength*.7,q.x)),side*(b.halfWidth+r+.12))
}
function worldPoint(b,x,z){
 const c=Math.cos(b.yaw),s=Math.sin(b.yaw);return [b.x+x*c+z*s,b.z-x*s+z*c]
}
export function safeVehicleExit(b,x,z,accept,r=pedestrianRadius){
 // Begin with both door/seat sides. Consider nose/rear and corner escape
 // points; never dismount into a car or wall when all candidates are blocked.
 for(const d of [.14,.4,.72]){
  const side=b.halfWidth+r+d,end=b.halfLength+r+d
  const candidates=[[0,side],[0,-side],[-b.halfLength*.63,side],[-b.halfLength*.63,-side],[b.halfLength*.63,side],[b.halfLength*.63,-side],[end,0],[-end,0]].map(p=>worldPoint(b,...p))
  candidates.sort((a,b)=>Math.hypot(a[0]-x,a[1]-z)-Math.hypot(b[0]-x,b[1]-z))
  for(const [a,c] of candidates)if(outsideVehicle(a,c,b,r)&&accept(a,c))return [a,c]
 }
 return null
}
// Recovery for overlaps caused by older saved positions or traffic approaching:
// permit movement only when the candidate increases clearance, never deeper.
export function allowVehicleStep(fromX,fromZ,toX,toZ,b,r=pedestrianRadius){
 const start=vehicleDistance(fromX,fromZ,b),end=vehicleDistance(toX,toZ,b)
 return end>=r || start<r&&end>start+1e-6
}
