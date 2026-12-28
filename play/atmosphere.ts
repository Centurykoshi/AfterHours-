import * as T from 'three'

// One atlas, one transparent draw, no particle objects in the scene graph.
// The fallback paints the same sprites against its existing software depth buffer.
const TAU=Math.PI*2,cap=512,S=64
const fract=n=>n-Math.floor(n)
const hash=n=>fract(Math.sin(n*71.21+3.75)*9213.07)
function makeAtlas(){
 const sheet=document.createElement('canvas')
 sheet.width=4*S;sheet.height=4*S
 const c=sheet.getContext('2d')!
 for(let i=0;i<16;i++){
  c.save();c.translate((i%4+.5)*S,(Math.floor(i/4)+.5)*S)
  if(i<4){
   c.fillStyle=['#f5b345','#c85426','#e8ec83','#ffbbca'][i]
   c.beginPath();c.moveTo(-28,0);c.quadraticCurveTo(-8,-28,27,-4);c.quadraticCurveTo(8,23,-28,0);c.fill()
   c.strokeStyle='#86522288';c.lineWidth=2;c.beginPath();c.moveTo(-29,3);c.lineTo(14,-3);c.stroke()
  }else if(i<9){
   const g=c.createRadialGradient(0,0,0,0,0,30)
   const hue=['#fff69a','#fffef0','#ffba4c','#fff3dc','#dbac74'][i-4]
   g.addColorStop(0,hue);g.addColorStop(.18,hue+'ce');g.addColorStop(.65,hue+'48');g.addColorStop(1,hue+'00')
   c.fillStyle=g;c.fillRect(-31,-31,62,62)
  }else if(i===9){
   c.strokeStyle='#d3ffff';c.lineWidth=2.8;c.beginPath();c.arc(0,0,27,0,TAU);c.stroke()
  }else if(i===10){
   c.fillStyle='#c7ebff';c.fillRect(-8,-29,16,58)
  }else if(i===11){
   c.fillStyle='#fffad9';c.beginPath();c.moveTo(-30,0);for(const [x,y] of [[-4,-4],[0,-27],[4,-4],[30,0],[4,4],[0,27],[-4,4]])c.lineTo(x,y);c.fill()
  }else if(i<14){
   c.fillStyle=i===12?'#ffb02d':'#86def6';c.strokeStyle='#513634';c.lineWidth=3
   for(const s of [-1,1]){c.beginPath();c.ellipse(s*13,-6,10,19,s*.55,0,TAU);c.ellipse(s*11,10,8,11,0,0,TAU);c.fill();c.stroke()}
  }else{
   c.strokeStyle='#243a46';c.lineWidth=5;c.lineCap='round';c.beginPath();c.moveTo(-28,i===14?-15:8);c.lineTo(0,5);c.lineTo(28,i===14?-15:8);c.stroke()
  }
  c.restore()
 }
 return sheet
}

export function atmosphere(scene,canvas){
 const sheet=makeAtlas(),tex=new T.CanvasTexture(sheet)
 tex.colorSpace=T.SRGBColorSpace;tex.minFilter=T.LinearFilter;tex.generateMipmaps=false
 const geo=new T.BufferGeometry(),idx=new Uint16Array(cap*6)
 function buffer(name,n){
  const a=new T.BufferAttribute(new Float32Array(cap*4*n),n)
  a.setUsage(T.DynamicDrawUsage);geo.setAttribute(name,a);return a
 }
 const pos=buffer('position',3),uv=buffer('uv',2),rgba=buffer('color',4)
 rgba.array.fill(1)
 for(let i=0;i<cap;i++){const j=i*4;idx.set([j,j+1,j+2,j,j+2,j+3],6*i)}
 geo.setIndex(new T.BufferAttribute(idx,1))
 const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({map:tex,transparent:true,vertexColors:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true}))
 mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=5;mesh.name='Street atmosphere';scene.add(mesh)
 const sky=document.createElement('canvas');sky.width=1;sky.height=128
 const skyCtx=sky.getContext('2d')!,skyMap=new T.CanvasTexture(sky),original=scene.background
 skyMap.colorSpace=T.SRGBColorSpace;skyMap.generateMipmaps=false;skyMap.minFilter=T.LinearFilter
 const palettes=[['#5baad5','#ffe6b3'],['#664d85','#ffad68'],['#10203e','#485975'],['#627c94','#bdcbd1'],['#a2b5c3','#e0dacf']]
 let skyKey=-1,rows=null
 function skyColor(k){
  if(k!==skyKey){
   skyKey=k
   const g=skyCtx.createLinearGradient(0,0,0,80)
   g.addColorStop(0,palettes[k][0]);g.addColorStop(1,palettes[k][1]);skyCtx.fillStyle=g;skyCtx.fillRect(0,0,1,128)
   rows=new Uint32Array(skyCtx.getImageData(0,0,1,128).data.buffer);skyMap.needsUpdate=true
  }
  scene.background=skyMap
 }
 const sprites=new Float32Array(cap*8),front=new T.Vector3(),right=new T.Vector3(),up=new T.Vector3()
 const matrix=new T.Matrix4(),v=new T.Vector3()
 // Repeatable sampling keeps the effects independent of the town generator.
 const seeds=Float32Array.from({length:402},(_,i)=>hash(i))
 const motion=matchMedia('(prefers-reduced-motion: reduce)')
 let viewIsOrtho=false
 let time=0,count=0,limit=cap,lastX=Infinity,lastZ=Infinity,lastRide=0,slot=0,elapsed=0,stride=0
 const trail=Array.from({length:24},()=>({x:0,z:0,born:-10,side:1}))
 function add(id,x,y,z,w,h,alpha,a=0){
  if(count>=limit||alpha<.018)return
  v.set(x,y,z).applyMatrix4(matrix)
  if(!viewIsOrtho&&v.z<.91)return
  if(!Number.isFinite(v.x)||Math.abs(v.x)>1.24||Math.abs(v.y)>1.28||v.z< -1||v.z>1)return
  if(!canvas.dataset.gpu){
   const offset=count*8
   sprites[offset]=id;sprites[offset+1]=x;sprites[offset+2]=y;sprites[offset+3]=z
   sprites[offset+4]=w;sprites[offset+5]=h;sprites[offset+6]=alpha;sprites[offset+7]=a
  }else{
   const c=Math.cos(a),s=Math.sin(a),u=id%4,t=Math.floor(id/4)
   for(let j=0;j<4;j++){
    const r=j===1||j===2,b=j<2,px=(r?.5:-.5)*w,py=(b?-.5:.5)*h
    const dx=c*px+s*py,dy=c*py-s*px,k=count*4+j
    const vertical=id===9?front:up
    pos.setXYZ(k,x+dx*right.x+dy*vertical.x,y+dx*right.y+dy*vertical.y,z+dx*right.z+dy*vertical.z)
    uv.setXY(k,(u+(r?.99:.01))*.25,1-(t+(b?.99:.01))*.25)
    rgba.setW(k,alpha)
   }
  }
  count++
 }
 function update(view,p,dt,outdoor,night,hour,weather,ride,speed,yaw,compact,chunks,streets,parks,houses,vents){
  count=0;mesh.visible=false
  if(!outdoor){scene.background=original;rows=null;skyKey=-1;lastX=Infinity;return}
  skyColor(night?2:weather===1?3:weather===2?4:hour<7||hour>17.4?1:0)
  if(motion.matches){lastX=Infinity;return}
  limit=compact||!canvas.dataset.gpu?190:cap
  time+=Math.min(.1,dt)
  const t=time,rain=weather===1,wind=.74+.34*Math.sin(.79*t)
  viewIsOrtho=view.isOrthographicCamera
  matrix.multiplyMatrices(view.projectionMatrix,view.matrixWorldInverse)
  right.setFromMatrixColumn(view.matrixWorld,0);up.setFromMatrixColumn(view.matrixWorld,1)
  front.set(right.z,0,-right.x)
  // Leave puffs at the actual wheel positions. Never bridge a teleport.
  const moved=Math.hypot(lastX-p.x,lastZ-p.z)
  if(moved>6||ride!==lastRide){
   for(const q of trail)q.born=-10
   elapsed=stride=0
  }else if(!ride&&moved>.001){
   stride+=moved
   if(stride>.84){
    stride%=.84
    const q=trail[slot++%trail.length],side=slot%2?1:-1
    q.x=p.x-.19*Math.sin(yaw)+side*.14*Math.cos(yaw)
    q.z=p.z-.19*Math.cos(yaw)-side*.14*Math.sin(yaw)
    q.born=t;q.side=side
   }
  }else if(ride&&speed>2&&moved>.01){
   elapsed+=dt
   if(elapsed>.066){
    elapsed=0
    for(const side of [-1,1]){
     const q=trail[slot++%trail.length],rear=ride===2?.92:1.42,axle=ride===2?.11:.87
     q.x=p.x-Math.sin(yaw)*rear+side*Math.cos(yaw)*axle
     q.z=p.z-Math.cos(yaw)*rear-side*Math.sin(yaw)*axle
     q.born=t;q.side=side
    }
   }
  }
  lastX=p.x;lastZ=p.z;lastRide=ride
  for(const q of trail){
   const age=t-q.born
   if(!ride){
    if(age<.41)add(rain?9:8,q.x,.09+age*(rain?0:.22),q.z,.18+age,.18+age,(.41-age)*(rain?1.9:.72))
   }else if(age<.68)add(rain?5:8,q.x+age*.3*q.side,.15+age*.56,q.z,.38+age,.34+age,(.68-age)*.65)
  }
  for(const lake of parks){
   if(Math.abs(p.x-lake.x)>26||Math.abs(p.z-lake.z)>19)continue
   for(let i=0;i<17;i++){
    const x=lake.x+Math.sin(i*2.28)*7,z=lake.z+Math.cos(i*3.73)*2.4
    const phase=fract(t*.44+i*.71)
    if(i%3===0)add(9,x,.095,z,2*phase,2*phase,.74*(1-phase))
    else add(11,x,.13,z,.62,.22,Math.sin(phase*Math.PI)**6*.94)
   }
  }
  for(const k of chunks.keys()){
   const tile=streets[k],x=tile.x,z=tile.z
   if(Math.abs(x-p.x)>36||Math.abs(z-p.z)>24)continue
   for(const side of [-1,1]){
    const tx=x+10*side,tz=z+10
    if(night){
     const lx=x+12*side
     if(k%3===1)for(const d of [-.52,.52])add(6,lx+d,3.57,z-.6,2,2,.47)
     else add(6,lx,k%3?3.58:3,k%3?z+.38:z-.6,2.6,2.6,.56)
    }
    if(rain)continue
    const kind=Math.abs(Math.round(tx*5+tz*17))%5
    for(let i=0;i<6;i++){
     const seed=k*2.35+i*37+side,phase=fract(seed*.71+t*.19)
     if(night){
      add(4,tx+2*Math.sin(seed+t*.6),1+.45*Math.cos(t+seed),tz+Math.sin(seed*2+t),.35,.35,.53+.46*Math.sin(t*2+seed))
     }else{
      add(kind===4?3:i%3,tx+Math.sin(seed+t*2)*.68+phase*2,3.3*(1-phase)+.1,tz+Math.cos(seed+t)*1.4,.245,.07+.12*Math.abs(Math.sin(seed+4*t)),Math.sin(phase*Math.PI),t*2+seed)
     }
    }
   }
  }
  // Short gusts sweep loose leaves along pavement, with individual tumbles.
  if(!rain&&!night)for(const k of chunks.keys()){
   const {x,z}=streets[k]
   if(Math.abs(x-p.x)>33||Math.abs(z-p.z)>22)continue
   for(let i=0;i<12;i++){
    const seed=seeds[k+i*13],phase=fract(seed+t*.071)
    const tumble=t*4+seed*24,envelope=Math.sin(phase*Math.PI)
    const px=x-13+26*phase,pz=z+3+3.5*Math.sin(i*7.47+k+phase*2)
    const rise=Math.abs(Math.sin(tumble*.66))*(.2+wind*.86)*envelope
    add(i%3,px,.13+rise,pz,.26+seed*.14,.08+.17*Math.abs(Math.sin(tumble)),Math.min(1,envelope*3),tumble*.63)
   }
  }
  if(!rain){
   for(const [x,y,z] of vents){
    if(Math.abs(p.x-x)>24||Math.abs(p.z-z)>22)continue
    for(let i=0;i<5;i++){
     const phase=fract(t*.28+i*.2+x)
     add(7,x+phase*phase*1.36+phase*.2*Math.sin(t),y+phase*2.6,z,.55+phase*1.8,.65+phase*1.6,.42*(1-phase))
    }
   }
   for(const [x,z] of houses){
    for(const side of [-1,1]){
     const a=t+side*x
     if(night){
      add(6,x+side*2.08,1.8,z+2.87,3.1,2.8,.37)
      for(let j=0;j<3;j++){
       const phase=a+j*2.19
       add(4,x+side*2.1+Math.sin(phase)*1.25,1.2+.51*Math.cos(phase*1.4),z+3.78+.59*Math.sin(phase*.68),.37,.37,.6+.39*Math.sin(phase*2))
      }
     }else add(side<0?12:13,x+side*2.1+Math.sin(a)*.84,1.7+.32*Math.sin(2.4*a),z+3.42+Math.cos(a)*.46,.14+.32*Math.abs(Math.cos(t*14+x)),.32,.96,Math.cos(a)*.56)
    }
   }
   if(!night)for(const k of chunks.keys()){
    const tile=streets[k],pass=fract(t*.038+seeds[k])
    if(pass>.46||Math.abs(tile.z-p.z)>22||Math.abs(tile.x-p.x)>38)continue
    for(let i=-2;i<=2;i++){
     const x=tile.x+88*(pass-.23)-Math.abs(i)*1.2,z=tile.z+7+i*.93
     add(14+Number(Math.sin(t*8+i)>0),x,6.7+Math.sin(t+i)*.15,z,.72,.48,Math.min(1,Math.sin(pass/.46*Math.PI)*4))
    }
   }
  }
  // Repeat in world space so camera turns and walking don't drag the rain.
  const n=rain?(compact?175:340):(compact?56:112)
  for(let i=0;i<n;i++){
   const u=seeds[i+1],v=seeds[i+61],span=rain?22:27
   const x=p.x+span*(fract(u+(t*(rain?1.35:.48)-p.x)/span)-.5)
   const z=p.z+span*(fract(v+(.35*Math.sin(i+t)-p.z)/span)-.5)
   const fade=Math.min(1,(span/2-Math.max(Math.abs(x-p.x),Math.abs(z-p.z)))/2)
   if(rain){
    const phase=fract(i*.721+t*1.31)
    add(10,x,.12+7*(1-phase),z,.09,.47,.53*fade,.16)
    if(phase<.17)add(9,x-phase*1.03,.081,z,phase*3,phase*3,fade*(.17-phase)*4)
   }else if(weather===2){
    add(7,x,1+.74*Math.sin(i+t*.42),z,6,1.7,.12*fade)
   }else{
    const glow=.5+.48*Math.cos(i+2*t)
    add(night?4:5,x,1.65+Math.sin(t*.74+i)*1.12,z,night?.31:.16,night?.31:.16,fade*glow*.86)
   }
  }
  if(canvas.dataset.gpu){
   geo.setDrawRange(0,count*6)
   for(const attr of [pos,uv,rgba]){attr.clearUpdateRanges();attr.addUpdateRange(0,count*4*attr.itemSize);attr.needsUpdate=true}
   mesh.visible=count>0
  }
 }
 function paint(ctx,view,depth,w,h){
  const ortho=view.isOrthographicCamera,k=h*view.projectionMatrix.elements[5]*.5
  ctx.save()
  for(let i=0;i<count;i++){
   const j=i*8,id=sprites[j]
   v.set(sprites[j+1],sprites[j+2],sprites[j+3]).applyMatrix4(view.matrixWorldInverse)
   const d=-v.z
   if(d<.4)continue
   const scale=ortho?k:k/d,x=w*.5+v.x*scale,y=h*.5-v.y*scale
   const z=ortho?v.z-view.matrixWorldInverse.elements[14]:1/d
   if(x<0||y<0||x>=w||y>=h||z+.0001<depth[Math.floor(y)*w+Math.floor(x)])continue
   const r=sprites[j+7],c=Math.cos(r),s=Math.sin(r)
   ctx.setTransform(c,s,-s,c,x,y);ctx.globalAlpha=sprites[j+6]
   const a=sprites[j+4]*scale,b=sprites[j+5]*scale*(id===9?(ortho?.62:.23):1)
   ctx.drawImage(sheet,id%4*S,Math.floor(id/4)*S,S,S,-a/2,-b/2,a,b)
  }
  ctx.restore()
 }
 return {update,paint,get sky(){return rows}}
}
