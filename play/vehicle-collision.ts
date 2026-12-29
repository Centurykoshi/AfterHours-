// Ground-plane collision dimensions follow the visible car/bike model axes:
// car x +/-2.135, z +/-1.05 (tyres/mirrors); unscaled motorcycle x +/-1.31, z +/-.46.
// Positive world yaw is Three.js Y rotation, car local X is forward.
export const bikeScale=1.22
export const pedestrianRadius=.32
export function vehicleBody(x,z,yaw,bike=false){
 return {x,z,yaw,halfLength:bike?1.32*bikeScale:2.15,halfWidth:bike?.48*bikeScale:1.06}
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

// Symmetric oriented rectangle overlap, including two rotating vehicle bodies.
// A small contact tolerance keeps bumper contact stable without making the
// sides use the length of a car as the collision radius.
export function vehiclesOverlap(a,b,padding=.02){
 const axes=q=>[[Math.cos(q.yaw),-Math.sin(q.yaw)],[Math.sin(q.yaw),Math.cos(q.yaw)]]
 const A=axes(a),B=axes(b),dot=(u,v)=>u[0]*v[0]+u[1]*v[1],delta=[b.x-a.x,b.z-a.z]
 for(const axis of [...A,...B]){
  const ra=a.halfLength*Math.abs(dot(axis,A[0]))+a.halfWidth*Math.abs(dot(axis,A[1]))
  const rb=b.halfLength*Math.abs(dot(axis,B[0]))+b.halfWidth*Math.abs(dot(axis,B[1]))
  if(Math.abs(dot(delta,axis))>=ra+rb+padding)return false
 }
 return true
}
// Dense support grid tests the full physical vehicle against the existing
// scenery query. At <=0.36 spacing, a .26 terrain margin covers gaps even
// between samples; no giant center circle or nose underestimation.
const supportCache=new Map()
function supports(body){
 const key=body.halfLength+'/'+body.halfWidth
 if(supportCache.has(key))return supportCache.get(key)
 const nx=Math.ceil(body.halfLength*2/.36),nz=Math.ceil(body.halfWidth*2/.36),rows=[]
 for(let i=0;i<=nx;i++)for(let j=0;j<=nz;j++)rows.push([-body.halfLength+2*body.halfLength*i/nx,-body.halfWidth+2*body.halfWidth*j/nz])
 supportCache.set(key,rows);return rows
}
export function vehicleTerrainClear(body,accept){
 const c=Math.cos(body.yaw),s=Math.sin(body.yaw)
 for(const [x,z] of supports(body))if(!accept(body.x+x*c+z*s,body.z-x*s+z*c))return false
 return true
}
export function validTravelDestination(x,z,accept){
 if(!Number.isFinite(x)||!Number.isFinite(z))return null
 // Never change scene until a legal destination exists. Try requested point
 // then a bounded ring of nearby positions, then the nearest road lane.
 if(accept(x,z))return [x,z]
 for(let radius=.4;radius<=3.21;radius+=.4)for(let i=0;i<16;i++){
  const angle=i*Math.PI/8,tx=x+Math.cos(angle)*radius,tz=z+Math.sin(angle)*radius
  if(accept(tx,tz))return [tx,tz]
 }
 const tx=Math.max(-202,Math.min(202,x)),tz=Math.max(-117,Math.min(123,Math.round(z/24)*24+3))
 return accept(tx,tz)?[tx,tz]:null
}
export function clearGroundSegment(x,z,toX,toZ,accept,maximum=1.45){
 const length=Math.hypot(toX-x,toZ-z)
 if(!Number.isFinite(length)||length>maximum)return false
 const samples=Math.max(1,Math.ceil(length/.10))
 for(let i=0;i<=samples;i++){const t=i/samples;if(!accept(x+(toX-x)*t,z+(toZ-z)*t))return false}
 return true
}
export function canEnterVehicle(b,x,z,accept,r=pedestrianRadius){
 const distance=vehicleDistance(x,z,b)
 if(distance<r-.03||distance>1.05)return false
 const clear=(a,c)=>outsideVehicle(a,c,b,r-.03)&&accept(a,c)
 const ready=closestVehicleSide(b,x,z,r)
 if(clearGroundSegment(x,z,...ready,clear))return true
 // Mount only from a physically accessible door/seat side. Emergency exit
 // may use bumper positions, but those are not doors and must never permit entry.
 const d=b.halfWidth+r+.14
 for(const side of [d,-d])for(const along of [0,-b.halfLength*.63,b.halfLength*.63]){
  const target=worldPoint(b,along,side)
  if(clearGroundSegment(x,z,...target,clear))return true
 }
 return false
}

// The stick describes a world-space destination. Back out instead of
// trying to rotate the entire wheelbase through a wall or parked car.
export function bikeStep(x,z,yaw,velocity,dx,dz,dt,clear,model='moto',wet=false){
 const racer=model==='racer',tour=model==='tour',grip=wet?(tour?.97:.81):1
 const mag=Math.hypot(dx,dz),input=Math.min(1,mag)
 const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
 let turn=mag?wrap(Math.atan2(dx,dz)-yaw):0
 const reverse=Math.abs(turn)>2.28
 if(reverse)turn=wrap(turn+Math.PI)
 const target=input*(reverse?-3.6:tour?11.7:model==='moto'?12.8:14)*Math.max(0,Math.cos(turn))
 const rate=(velocity*target<0||!mag?(tour?9:7):racer?5.5:4)*grip
 let speed=velocity+(target-velocity)*(1-Math.exp(-dt*rate))
 if(Math.abs(speed)<.015)speed=0
 const limit=dt*grip*(tour?.88:racer?1.12:1)*(4.2-Math.min(1,Math.abs(speed)/14)*2.1)
 const delta=Math.min(limit,Math.max(-limit,turn))
 // Check the entire short arc as well as the translation. If rotation
 // fails, the original heading can still roll away from the obstacle.
 let heading=yaw
 if(delta&&clear(x,z,yaw+delta*.5)&&clear(x,z,yaw+delta))heading=yaw+delta
 const dist=speed*dt
 function canRoll(h,d){
  const a=Math.sin(h)*d,b=Math.cos(h)*d
  return (Math.abs(d)<.13||clear(x+a*.5,z+b*.5,h))&&clear(x+a,z+b,h)
 }
 // Keep walking the bike back while the bars are pinned. Otherwise each
 // lateral input brakes the previous reverse step and stalls at the wall.
 if(heading===yaw&&Math.abs(turn)>1.15&&Math.abs(speed)<1.6&&!reverse&&canRoll(yaw,-1.45*dt)){
  return {x:x-Math.sin(yaw)*1.45*dt,z:z-Math.cos(yaw)*1.45*dt,yaw,speed:-1.45,hit:0}
 }
 if(dist&&canRoll(heading,dist))return {x:x+Math.sin(heading)*dist,z:z+Math.cos(heading)*dist,yaw:heading,speed,hit:0}
 if(dist&&heading!==yaw&&canRoll(yaw,dist))return {x:x+Math.sin(yaw)*dist,z:z+Math.cos(yaw)*dist,yaw,speed,hit:0}
 // A broadside request in a tight space lets the rider paddle backwards
 // by a few centimetres per frame until there is room to steer.
 if(mag&&heading===yaw&&Math.abs(turn)>.55){
  const d=-1.45*dt
  if(canRoll(yaw,d))return {x:x+Math.sin(yaw)*d,z:z+Math.cos(yaw)*d,yaw,speed:-1.45,hit:0}
 }
 return {x,z,yaw:heading,speed:0,hit:Math.abs(speed)}
}
