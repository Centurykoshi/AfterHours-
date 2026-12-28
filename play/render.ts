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
 const render=(root,pixels,zbuf,w,h,matrix,scale,cx,cy)=>{
 const view=cam.getWorldDirection(new T.Vector3())
 root.updateMatrixWorld(true)
 root.traverseVisible(obj=>{
 if(!obj.isMesh)return
 const geo=obj.geometry,attr=geo.attributes.position,idx=geo.index?.array
 const world=new T.Matrix4().multiplyMatrices(matrix,obj.matrixWorld)
 if(!geo.boundingSphere)geo.computeBoundingSphere()
 point.copy(geo.boundingSphere.center).applyMatrix4(world)
 const reach=geo.boundingSphere.radius*obj.matrixWorld.getMaxScaleOnAxis()*scale
 if(Math.abs(cx+point.x*scale-w/2)>w/2+reach||Math.abs(cy-point.y*scale-h/2)>h/2+reach)return
 if(verts.length<attr.count*3)verts=new Float64Array(attr.count*3)
 for(let i=0,k=0;i<attr.count;i++){
  vtx.fromBufferAttribute(attr,i).applyMatrix4(world)
  verts[k++]=cx+vtx.x*scale;verts[k++]=cy-vtx.y*scale;verts[k++]=vtx.z
 }
 const c=obj.material.color,profile=on()?obj.material.userData.profile:0
 const count=idx?idx.length:attr.count
 const normalMat=new T.Matrix3().getNormalMatrix(obj.matrixWorld)
 for(let i=0;i<count;i+=3){
 const i0=3*(idx?idx[i]:i),i1=3*(idx?idx[i+1]:i+1),i2=3*(idx?idx[i+2]:i+2)
 const x=verts[i0],y=verts[i0+1],z=verts[i0+2],x2=verts[i1],y2=verts[i1+1],z2=verts[i1+2],x3=verts[i2],y3=verts[i2+1],z3=verts[i2+2]
 const a=x2-x,b=y2-y,d=x3-x,e=y3-y,det=a*e-b*d
 if(Math.abs(det)<.0001||Math.max(x,x2,x3)<0||Math.min(x,x2,x3)>=w||Math.max(y,y2,y3)<0||Math.min(y,y2,y3)>=h)continue
 n.fromBufferAttribute(geo.attributes.normal,idx?idx[i]:i).applyMatrix3(normalMat).normalize()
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
 if(D<zbuf[j])continue
 zbuf[j]=D;const m=j*4;pixels[m]=rr;pixels[m+1]=gg;pixels[m+2]=bb;pixels[m+3]=profile===.25?64:profile===.65?166:255
 }
 }
 })
 }
 const rot=new T.Matrix4()
 let temp,cache,buf,bg,zbg,lastX,lastY
 return {settings,fit(){const ratio=Math.min(1,Math.sqrt(420000/(innerWidth*innerHeight)));canvas.width=Math.round(innerWidth*ratio);canvas.height=Math.round(innerHeight*ratio);env=null},paint(stage,actors){
 const w=canvas.width,h=canvas.height,p=w/(cam.right-cam.left)
 cam.updateMatrixWorld();rot.copy(cam.matrixWorldInverse).setPosition(0,0,0)
 const tx=cam.matrixWorldInverse.elements[12],ty=cam.matrixWorldInverse.elements[13]
 if(env!==stage||Math.abs(tx-ox)>10||Math.abs(ty-oy)>8){
 ox=tx;oy=ty
 env=stage;ppm=Math.min(stage.userData.town?28:38,Math.max(12,p))
 W=Math.ceil(ppm*(w/p+24));H=Math.ceil(ppm*(h/p+20))
 atlas=ctx.createImageData(W,H);depth=new Float32Array(W*H).fill(-999)
 render(env,atlas.data,depth,W,H,rot,ppm,W/2+ox*ppm,H/2-oy*ppm)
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
 out[i]=ok&&cache[j]?cache[j]:0xff938345;buf[i]=ok?depth[j]:-999
 }}
 bg.set(out);zbg.set(buf)
 }else{out.set(bg);buf.set(zbg)}
 render(actors,temp.data,buf,w,h,rot,p,w/2+tx*p,h/2-ty*p)
 if(on())shadeSoftware(temp.data,buf,w,h,p,settings,zbg)
 ctx.putImageData(temp,0,0)
 }}
}
