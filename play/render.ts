import {illuminate} from './sources.js'
import {pipeline,shadeSoftware} from './lighting.js'
import * as T from 'three'
export function renderer(canvas:HTMLCanvasElement,scene:T.Scene,cam:T.OrthographicCamera){
 const settings={mode:'off',ao:.94,sss:1,compare:false,failed:false}
 try{
 const prefs=JSON.parse(localStorage.getItem('quay.graphics')||'{}')
 if(['high','off','balanced'].includes(prefs.mode))settings.mode=prefs.mode
 for(const k of ['ao','sss'])if(Number.isFinite(prefs[k]))settings[k]=Math.max(0,Math.min(1.4,prefs[k]))
 }catch{}
 const gl=canvas.getContext('webgl2',{antialias:true,alpha:false})
 if(gl){
  canvas.dataset.gpu='1'
  const r=new T.WebGLRenderer({canvas,context:gl,antialias:true})
  r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap
  return {settings,...pipeline(r,scene,cam,gl,settings)}
 }
 // Orthographic CPU path for browsers without WebGL. Bake a depth atlas once per room.
 const on=()=>settings.mode!=='off'&&!settings.compare&&(settings.ao>0||settings.sss>0)
 const ctx=canvas.getContext('2d')
 let ox=0,oy=0;let env,atlas,depth,origin,ppm,W,H
 const key=new T.Vector3(-.6,.95,.45).normalize()
 // Reuse scratch storage across meshes and actors. Packed chunks are
 // authored in town coordinates, so cull around the transformed sphere.
 const point=new T.Vector3(),vtx=new T.Vector3(),n=new T.Vector3(),color=new T.Color()
 let verts=new Float64Array(3072)
 const clip=new Float64Array(12)
 const render=(root,pixels,zbuf,w,h,matrix,scale,cx,cy,eye=null,normals=null)=>{
 const focal=eye?h*.5*eye.projectionMatrix.elements[5]:0
 const view=(eye||cam).getWorldDirection(new T.Vector3())
 root.updateMatrixWorld(true)
 root.traverseVisible(obj=>{
 if(!obj.isMesh)return
 const geo=obj.geometry,attr=geo.attributes.position,idx=geo.index?.array
 const world=new T.Matrix4().multiplyMatrices(matrix,obj.matrixWorld)
 if(!geo.boundingSphere)geo.computeBoundingSphere()
 point.copy(geo.boundingSphere.center).applyMatrix4(world)
 const reach=geo.boundingSphere.radius*obj.matrixWorld.getMaxScaleOnAxis()*scale
 if(eye){
  const radius=reach/scale
  if(point.z-radius>=-eye.near||point.z+radius< -eye.far||
    Math.abs(point.x)>radius+(radius-point.z)*w/(2*focal)||
    Math.abs(point.y)>radius+(radius-point.z)*h/(2*focal))return
 }else if(Math.abs(cx+point.x*scale-w/2)>w/2+reach||Math.abs(cy-point.y*scale-h/2)>h/2+reach)return
 if(verts.length<attr.count*3)verts=new Float64Array(attr.count*3)
 for(let i=0,k=0;i<attr.count;i++){
  vtx.fromBufferAttribute(attr,i).applyMatrix4(world)
  if(eye){verts[k++]=vtx.x;verts[k++]=vtx.y;verts[k++]=-vtx.z;continue}
  verts[k++]=cx+vtx.x*scale;verts[k++]=cy-vtx.y*scale;verts[k++]=vtx.z
 }
 const c=obj.material.color,profile=on()?obj.material.userData.profile:0
 const count=idx?idx.length:attr.count
 const normalMat=new T.Matrix3().getNormalMatrix(obj.matrixWorld)
 for(let i=0;i<count;i+=3){
 const i0=3*(idx?idx[i]:i),i1=3*(idx?idx[i+1]:i+1),i2=3*(idx?idx[i+2]:i+2)
 // Clip triangles against the eye plane before dividing by depth.
 // A crossing triangle may become a quad. Rasterize its two fan triangles.
 let countOut=3
 if(eye){
  countOut=0
  let prev=i2
  for(let m=0;m<3;m++){
   const next=m===0?i0:m===1?i1:i2,z0=verts[prev+2],z1=verts[next+2]
   if((z0>=eye.near)!==(z1>=eye.near)){
    const t=(eye.near-z0)/(z1-z0),j=countOut++*3
    clip[j]=cx+focal*(verts[prev]+t*(verts[next]-verts[prev]))/eye.near
    clip[j+1]=cy-focal*(verts[prev+1]+t*(verts[next+1]-verts[prev+1]))/eye.near
    clip[j+2]=1/eye.near
   }
   if(z1>=eye.near){
    const j=countOut++*3
    clip[j]=cx+focal*verts[next]/z1;clip[j+1]=cy-focal*verts[next+1]/z1;clip[j+2]=1/z1
   }
   prev=next
  }
 }
 for(let fan=1;fan<countOut-1;fan++){
 const src=eye?clip:verts,j0=eye?0:i0,j1=eye?fan*3:i1,j2=eye?j1+3:i2
 const x=src[j0],y=src[j0+1],z=src[j0+2],x2=src[j1],y2=src[j1+1],z2=src[j1+2],x3=src[j2],y3=src[j2+1],z3=src[j2+2]
 const a=x2-x,b=y2-y,d=x3-x,e=y3-y,det=a*e-b*d
 if(Math.abs(det)<.0001||Math.max(x,x2,x3)<0||Math.min(x,x2,x3)>=w||Math.max(y,y2,y3)<0||Math.min(y,y2,y3)>=h)continue
 n.fromBufferAttribute(geo.attributes.normal,idx?idx[i]:i).applyMatrix3(normalMat).normalize()
 const packed=obj.material.isMeshBasicMaterial?0:(16+Math.round(n.x*15))|((16+Math.round(n.y*15))<<5)|((16+Math.round(n.z*15))<<10)
 const f=obj.material.isMeshBasicMaterial?1:.48+.72*Math.max(0,n.dot(key))
 color.copy(c).multiplyScalar(f).convertLinearToSRGB()
 const rim=profile?Math.max(0,-n.dot(key))*(1-Math.abs(n.dot(view))*.63)*settings.sss:0
 const rr=color.r*(255+rim*(profile===.25?66:26)),gg=color.g*(255+rim*(profile===.25?22:63)),bb=color.b*(255+rim*12)
 const l=Math.max(0,Math.floor(Math.min(x,x2,x3))),r=Math.min(w-1,Math.ceil(Math.max(x,x2,x3)))
 const t=Math.max(0,Math.floor(Math.min(y,y2,y3))),u=Math.min(h-1,Math.ceil(Math.max(y,y2,y3)))
 for(let Y=t;Y<=u;Y++)for(let X=l;X<=r;X++){
 const s=((X-x)*e-(Y-y)*d)/det,v=((Y-y)*a-(X-x)*b)/det
 if(s<-.00001||v<-.00001||s+v>1.00001)continue
 const j=Y*w+X,D=z+s*(z2-z)+v*(z3-z)
 if(D<zbuf[j]||(eye&&D<1/eye.far))continue
 if(normals)normals[j]=packed
 zbuf[j]=D;const m=j*4;pixels[m]=rr;pixels[m+1]=gg;pixels[m+2]=bb;pixels[m+3]=profile===.25?64:profile===.65?166:255
 }
 }
 }
 })
 }
 const rot=new T.Matrix4()
 let eyeImage,eyeDepth,eyeNormals,staticNormals,normals,savedNormals
 let temp,cache,buf,bg,zbg,lastX,lastY
 return {settings,fit(){const ratio=Math.min(1,Math.sqrt(420000/(innerWidth*innerHeight)));canvas.width=Math.round(innerWidth*ratio);canvas.height=Math.round(innerHeight*ratio);env=null},paint(stage,actors,view=cam,air=null,field=null){
 if(view!==cam){
  const w=canvas.width,h=canvas.height
  if(eyeImage?.width!==w||eyeImage?.height!==h){
   eyeImage=ctx.createImageData(w,h);eyeDepth=new Float32Array(w*h);eyeNormals=new Uint16Array(w*h)
  }
  const sky=air?.sky,frame=new Uint32Array(eyeImage.data.buffer)
  if(sky)for(let y=0;y<h;y++)frame.fill(sky[Math.floor(128*y/h)],y*w,(y+1)*w)
  else frame.fill(0xffb99876)
  eyeDepth.fill(0);eyeNormals.fill(0);view.updateMatrixWorld()
  for(const root of [stage,actors])render(root,eyeImage.data,eyeDepth,w,h,view.matrixWorldInverse,1,w/2,h/2,view,eyeNormals)
  illuminate(eyeImage,eyeDepth,eyeNormals,view,field)
  for(let i=3;i<eyeImage.data.length;i+=4)eyeImage.data[i]=255
  ctx.putImageData(eyeImage,0,0);return
 }
 const w=canvas.width,h=canvas.height,p=w/(cam.right-cam.left)
 cam.updateMatrixWorld();rot.copy(cam.matrixWorldInverse).setPosition(0,0,0)
 const tx=cam.matrixWorldInverse.elements[12],ty=cam.matrixWorldInverse.elements[13]
 if(env!==stage||Math.abs(tx-ox)>10||Math.abs(ty-oy)>8){
 ox=tx;oy=ty
 env=stage;ppm=Math.min(stage.userData.town?28:38,Math.max(12,p))
 W=Math.ceil(ppm*(w/p+24));H=Math.ceil(ppm*(h/p+20))
 atlas=ctx.createImageData(W,H);depth=new Float32Array(W*H).fill(-999)
 staticNormals=new Uint16Array(W*H);normals=new Uint16Array(w*h);savedNormals=new Uint16Array(w*h)
 render(env,atlas.data,depth,W,H,rot,ppm,W/2+ox*ppm,H/2-oy*ppm,null,staticNormals)
 if(on())shadeSoftware(atlas.data,depth,W,H,ppm,settings)
 lastX=lastY=null;bg=new Uint32Array(w*h);zbg=new Float32Array(w*h);temp=ctx.createImageData(w,h);cache=new Uint32Array(atlas.data.buffer);buf=new Float32Array(w*h)
 }
 const out=new Uint32Array(temp.data.buffer),ratio=ppm/p
 if(Math.abs(tx-lastX)*p>.3||Math.abs(ty-lastY)*p>.3||lastX===null){
 lastX=tx;lastY=ty
 for(let y=0;y<h;y++){
 const row=Math.floor(H/2+(y-h/2)*ratio+(ty-oy)*ppm)
 for(let x=0;x<w;x++){
 const col=Math.floor(W/2+(x-w/2)*ratio-(tx-ox)*ppm),i=y*w+x,j=row*W+col
 const ok=row>=0&&row<H&&col>=0&&col<W
 normals[i]=ok?staticNormals[j]:0
 out[i]=ok&&cache[j]?cache[j]:0xff938345;buf[i]=ok?depth[j]:-999
 }}
 bg.set(out);zbg.set(buf);savedNormals.set(normals)
 }else{out.set(bg);buf.set(zbg);normals.set(savedNormals)}
 render(actors,temp.data,buf,w,h,rot,p,w/2+tx*p,h/2-ty*p,null,normals)
 if(on())shadeSoftware(temp.data,buf,w,h,p,settings,zbg)
 illuminate(temp,buf,normals,cam,field,p)
 ctx.putImageData(temp,0,0)
 }}
}
