import {bikeScale} from './vehicle-collision.js'
import * as T from 'three'

// Capture fixtures before static meshes are merged. An unloaded block takes its lights with it.
export function fixture(mesh,kind){
 mesh.userData.fixture=kind
 return mesh
}
export function collectFixtures(root,inside=false){
 const list=root.userData.fixtures=[]
 root.updateMatrixWorld(true)
 root.traverse(o=>{
  const kind=o.userData.fixture
  if(!kind)return
  const p=o.getWorldPosition(new T.Vector3())
  if(kind==='window')p.add(new T.Vector3(0,0,.55).applyQuaternion(o.getWorldQuaternion(new T.Quaternion())))
  if(kind==='lamp')p.y-=.26
  list.push({x:p.x,y:p.y,z:p.z,kind})
 })
 if(inside&&!list.length)list.push({x:0,y:3.9,z:1,kind:'room'})
}
const warm=0xffbd72,amber=0xffa047,white=0xffeed0
export function lightRig(scene,gpu){
 const points=[],spots=[],halos=[]
 let shadow
 function optics(){
  const c=document.createElement('canvas');c.width=c.height=64
  const ctx=c.getContext('2d'),grad=ctx.createRadialGradient(32,32,0,32,32,32)
  for(const [r,a] of [[0,1],[.16,.56],[.36,.21],[.7,.04],[1,0]])grad.addColorStop(r,'rgba(255,255,255,'+a+')')
  ctx.fillStyle=grad;ctx.fillRect(0,0,64,64)
  const map=new T.CanvasTexture(c)
  for(let i=0;i<14;i++){
   const halo=new T.Sprite(new T.SpriteMaterial({map,transparent:true,opacity:.45,blending:T.AdditiveBlending,depthWrite:false}))
   halo.visible=false;scene.add(halo);halos.push(halo)
  }
  shadow=new T.SpotLight(warm,0,9,1.15,.56,2)
  shadow.shadow.mapSize.set(512,512);shadow.shadow.normalBias=.025;shadow.shadow.bias=-.0006
  shadow.shadow.camera.near=.18
  scene.add(shadow,shadow.target)
 }
 if(gpu)optics()
 // Fixed shader light counts during streaming and when switching seats.
 if(gpu){
  for(let i=0;i<10;i++){
   const l=new T.PointLight(warm,0,6,2);points.push(l);scene.add(l)
  }
  for(let i=0;i<4;i++){
   const l=new T.SpotLight(white,0,14,.46,.68,1.65)
   scene.add(l,l.target);spots.push(l)
  }
 }
 const bulbs=[],beams=[]
 function add(x,y,z,color,power,range,priority=0){
  bulbs.push({x,y,z,color,power,range,priority})
 }
 function vehicle(v,active,brake,level){
  const bike=v.id===2,angle=v.angle??Math.PI/2
  const dx=Math.sin(angle),dz=Math.cos(angle),nose=bike?.91*bikeScale:2.17,back=bike?1.09*bikeScale:2.22
  const pilot=active?-100:0
  for(const side of bike?[0]:[-1,1]){
   const x=v.x+dx*nose+dz*side*.645,z=v.z+dz*nose-dx*side*.645
   const y=bike?1.16*bikeScale:.825,aim=angle+side*.044
   const pitch=bike?.225:.16
   beams.push({x,y,z,dx:Math.sin(aim)*Math.cos(pitch),dy:-Math.sin(pitch),dz:Math.cos(aim)*Math.cos(pitch),
    color:bike?0xffe6b8:white,power:(bike?245:154)*level,range:bike?15:17,angle:bike?.38:.43,priority:pilot})
  }
  add(v.x-dx*back,bike?.865*bikeScale:.72,v.z-dz*back,0xff230e,(brake?10:2.3)*level,brake?4:2.7,pilot-3)
 }
 function sync(pool,list,p){
  for(const l of list)l.score=(l.x-p.x)**2+(l.z-p.z)**2+l.priority
  list.sort((a,b)=>a.score-b.score)
  if(list.length>pool.length&&gpu){
   const cutoff=list[pool.length].score
   for(let i=0;i<pool.length;i++)if(list[i].score>75)list[i].power*=Math.min(1,Math.max(0,(cutoff-list[i].score)/32))
   list.length=pool.length
  }
  for(let i=0;i<pool.length;i++){
   const light=pool[i],l=list[i]
   light.intensity=l?l.power:0
   if(!l)continue
   light.color.setHex(l.color);light.position.set(l.x,l.y,l.z);light.distance=l.range
   if(l.angle){
    light.angle=l.angle
    light.target.position.set(l.x+l.dx,l.y+l.dy,l.z+l.dz)
   }
  }
 }
 return function update(p,stage,chunks,inside,night,wet,rides,traffic,ride,braking,options){
  bulbs.length=beams.length=0
  const {torch,angle,fog,blackout,doorGlow,quality,clock,reverse,turn}=options
  const level=night?1:wet?.52:.17
  if(!inside&&doorGlow&&clock<doorGlow.until)add(doorGlow.x,1.6,doorGlow.z,0xffb660,16*Math.min(1,(doorGlow.until-clock)/900),5,-75)
  if(torch&&!ride){
   const dx=Math.sin(angle),dz=Math.cos(angle)
   beams.push({x:p.x+dx*.56,y:1.38,z:p.z+dz*.56,dx:dx*.967,dy:-.255,dz:dz*.967,color:0xfff6de,power:156,range:12,angle:.37,priority:-200,torch:true})
  }
  if(ride){
   const v=rides.find(v=>v.id===ride)
   if(v){
    const a=v.angle,dx=Math.sin(a),dz=Math.cos(a),tail=ride===2?1.1*bikeScale:2.24
    if(reverse)add(v.x-tail*dx,.68,v.z-tail*dz,white,5,3.6,-160)
    if(turn&&clock%850<430)for(const t of [1,-1])add(v.x+t*tail*dx+turn*dz*(ride===2?.27*bikeScale:.74),ride===2?1.16:.77,v.z+t*tail*dz-turn*dx*(ride===2?.27*bikeScale:.74),0xff880c,3.8,2.3,-135)
   }
  }
  function fixtures(group){
   for(const a of group.userData.fixtures||[]){
    const {x,y,z,kind}=a,d=(x-p.x)**2+(z-p.z)**2
    if(d>625)continue
    let fade=Math.min(1,(625-d)/300)
    if(!inside&&blackout&&Math.hypot(x-blackout.x,z-blackout.z)<18)continue
    if(kind==='lamp'&&Math.round(Math.abs(x+z))%5===0&&(clock+Math.abs(x)*113)%23000<380)fade*=.68+.31*Math.sin(clock*.048)
    if(kind==='lamp')add(x,y,z,warm,54*fade,8,-52)
    else if(kind==='twin')add(x,y,z,warm,30*fade,8,-44)
    else if(kind==='window')add(x,y,z,inside&&!night?0xffedcd:amber,(inside?12:6)*fade,4.8,12)
    else if(kind==='market')add(x,y,z,0xffcf88,24*fade,6,-18)
    else add(x,y,z,0xffd79f,inside?24:12,7)
   }
  }
  if(inside)fixtures(stage)
  else{
   if(night)for(const group of chunks.values())fixtures(group)
   for(const v of rides){
    const active=v.id===ride
    if(active||v.owner!=null||night&&v.obj?.visible)vehicle(v,active,active&&braking,active||v.owner!=null?level:.26)
   }
   for(const v of traffic)if(v.obj?.visible&&(night||wet))vehicle(v,false,false,level*.8)
  }
  sync(points,bulbs,p);sync(spots,beams,p)
  const lights=bulbs.concat(beams)
  if(gpu){
   shadow.intensity=0
   const pole=bulbs.find(l=>l.priority<=-44&&l.priority>=-52&&l.score<0)
   shadow.castShadow=quality==='high'&&!!pole
   if(shadow.castShadow){
    shadow.position.set(pole.x,pole.y-.31,pole.z+.16);shadow.target.position.set(pole.x,0,pole.z+.7)
    shadow.intensity=pole.power*.73
    points[bulbs.indexOf(pole)].intensity*=.4
   }
   for(let i=0;i<halos.length;i++){
    const h=halos[i],l=lights[i]
    h.visible=!!l&&!l.torch&&l.power>.2&&(night||inside||l.color===0xff230e)
    if(!h.visible)continue
    h.position.set(l.x,l.y+(l.priority===-52?.22:0),l.z)
    h.scale.setScalar(l.angle?1.6:l.power<6?1.15:2.45)
    h.material.color.setHex(l.color);h.material.opacity=Math.min(.54,l.power*.05)
   }
  }
  return {sources:lights,dark:night&&!inside,inside,wet:wet&&!inside,fog}
 }
}

// Shade visible surfaces from world-space lights after depth testing. A 4 m grid
// keeps the cost local even when a long road is visible in the driving camera.
const linear=Float32Array.from({length:256},(_,i)=>(i/255)**2)
const display=Uint8ClampedArray.from({length:4096},(_,i)=>255*Math.sqrt(i/4095))
export function illuminate(image,depth,normals,view,field,scale=0){
 if(!field||(!field.dark&&!field.sources.length&&!field.fog))return
 const {width:w,height:h,data}=image
 const grid=new Map()
 for(const l of field.sources){
  const c=new T.Color(l.color),r=l.range
  l.red=c.r;l.green=c.g;l.blue=c.b;l.range2=r*r
  if(l.angle){l.edge=Math.cos(l.angle);l.inv=1/(Math.cos(l.angle*.32)-l.edge)}
  for(let a=Math.floor((l.x-r)/4);a<=Math.floor((l.x+r)/4);a++){
   for(let b=Math.floor((l.z-r)/4);b<=Math.floor((l.z+r)/4);b++){
    const key=a+b*256
    if(!grid.has(key))grid.set(key,[])
    grid.get(key).push(l)
   }
  }
 }
 const m=view.matrixWorld.elements,eye=!scale
 const z0=eye?0:m[8]*m[12]+m[9]*m[13]+m[10]*m[14]
 const unit=eye?2/(h*view.projectionMatrix.elements[5]):1/scale
 const ar=field.dark?.145:field.inside?.61:1,ag=field.dark?.205:ar,ab=field.dark?.39:ar
 for(let y=0,j=0;y<h;y++){
  const row=(h*.5-y)*unit
  for(let x=0;x<w;x++,j++){
   const n=normals[j]
   if(!n)continue
   const d=eye?1/depth[j]:1,u=(x-w*.5)*unit*d,v=row*d,t=eye?-d:depth[j]-z0
   const X=m[0]*u+m[4]*v+m[8]*t+m[12],Z=m[2]*u+m[6]*v+m[10]*t+m[14]
   const list=grid.get(Math.floor(X/4)+256*Math.floor(Z/4))
   let R=ar,G=ag,B=ab
   if(list){
    const Y=m[1]*u+m[5]*v+m[9]*t+m[13]
    const nx=((n&31)-16)/15,ny=(((n>>5)&31)-16)/15,nz=((n>>10)-16)/15
    for(let k=0;k<list.length;k++){
     const l=list[k],a=l.x-X,b=l.y-Y,c=l.z-Z,r2=a*a+b*b+c*c
     if(r2>=l.range2)continue
     const dot=nx*a+ny*b+nz*c
     if(dot<=0)continue
     const inv=1/Math.sqrt(r2+.0001),cut=1-(r2/l.range2)**2
     let amount
     if(l.angle){
      const cos=-(a*l.dx+b*l.dy+c*l.dz)*inv
      if(cos<=l.edge)continue
      const f=Math.min(1,(cos-l.edge)*l.inv)
      amount=f*f*(3-2*f)*l.power/(1+Math.pow(r2,.825))
     }else amount=l.power/(1+r2)
     amount*=dot*inv*cut*cut*.37
     if(field.wet&&ny>.94&&Y<.04&&Y>=0){
      const reflected=(b*m[9]-a*m[8]-c*m[10])*inv
      if(reflected>.79)amount*=1+3.6*Math.pow(reflected,22)
     }
     R+=amount*l.red;G+=amount*l.green;B+=amount*l.blue
    }
   }
   const i=j*4
   data[i]=display[Math.min(4095,4095*linear[data[i]]*R)|0]
   data[i+1]=display[Math.min(4095,4095*linear[data[i+1]]*G)|0]
   data[i+2]=display[Math.min(4095,4095*linear[data[i+2]]*B)|0]
   if(field.fog){
    const f=Math.max(0,Math.min(.69,(eye?d-3:-t-40)*.022))
    data[i]+=(181-data[i])*f;data[i+1]+=(202-data[i+1])*f;data[i+2]+=(211-data[i+2])*f
   }
  }
 }
}
