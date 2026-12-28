import * as T from 'three'

// The scene is opaque. Reserve alpha in the intermediate linear colour buffer
// for the material profile. Ordinary surfaces and sky keep alpha = 1.
export const skin=.25,leaf=.65
const strengths={value:0}
export function profile(mat,kind:number,merged=false){
 mat.userData.profile=kind
 if(!merged&&!kind)return mat
 mat.customProgramCacheKey=()=>merged?'scatterBlocks':'scatter'+kind
 mat.onBeforeCompile=s=>{
  s.uniforms.uScatter=strengths
  const varying='varying float vProfile;\n'
  s.vertexShader=(merged?'attribute float tissue;\n':'')+varying+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vProfile='+(merged?'tissue':kind.toFixed(2))+';')
  s.fragmentShader=varying+'uniform float uScatter;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
  #if NUM_DIR_LIGHTS > 0
  if(vProfile>0.01 && uScatter>0.0){
    vec3 L=directionalLights[0].direction;
    float nl=dot(normal,L);
    float nv=abs(normal.z);
    bool isSkin=vProfile<0.45;
    // Slant thickness, with stronger extinction at shorter wavelengths in skin.
    vec3 extinction=isSkin?vec3(1.3,3.65,5.8):vec3(2.45,1.45,3.9);
    float thickness=(isSkin?0.72:0.42)*(0.28+0.72*nv);
    float transmission=pow(max(0.0,-nl),1.4)*(1.0-0.4*nv);
    float wrap=max(0.0,(nl+0.42)/1.42)-max(0.0,nl);
    outgoingLight+=diffuseColor.rgb*directionalLights[0].color*exp(-extinction*thickness)
      *(0.23*transmission+0.30*wrap)*uScatter;
  }
  #endif
  #include <opaque_fragment>
  if(vProfile>0.01)gl_FragColor.a=vProfile;
  `)
 }
 return mat
}

export const vertex=`varying vec2 st;
void main(){st=uv; gl_Position=vec4(position.xy,0.,1.);}`
const common=`
varying vec2 st;
uniform sampler2D depthMap, sourceMap, aoMap;
uniform vec2 pixel,aoPixel;
uniform float span,units,amount,scatter;
float depthAt(vec2 uv){return (1.0-texture2D(depthMap,uv).r)*span;}
`
// View space is affine for the game's orthographic camera. Use the smaller
// one-sided depth difference to avoid reconstructing a normal across an edge.
export const ambient=common+`
float slope(vec2 stepUV,float z){
 float a=depthAt(st+stepUV)-z,b=z-depthAt(st-stepUV);
 return abs(a)<abs(b)?a:b;
}
void main(){
 float z=depthAt(st);
 if(z<0.001){gl_FragColor=vec4(1.);return;}
 vec3 n=normalize(vec3(-slope(vec2(pixel.x,0.),z),-slope(vec2(0.,pixel.y),z),units));
 float sum=0.;
 vec2 dir=vec2(.92388,.38268);
 for(int i=0;i<TAPS;i++){
   float f=(float(i)+0.5)/float(TAPS);
   vec2 off=round(dir*(1.25+(0.84/units)*f*f));
   vec2 p=st+off*pixel;
   vec3 v=vec3(off*units,depthAt(p)-z);
   float d2=dot(v,v);
   float horizon=max(0.0,dot(n,v)*inversesqrt(max(1e-6,d2))-.105);
   sum+=horizon*(1.0-smoothstep(.025,1.08,d2));
   dir=mat2(-.737369,.67549,-.67549,-.737369)*dir;
 }
 float occ=clamp(1.-sum*(2.0/float(TAPS)),.36,1.);
 gl_FragColor=vec4(occ,occ,occ,1.);
}`
// Two-pass, per-channel diffusion. Neighbours with a different profile
// or large view-depth gaps cannot donate light to this surface.
export const diffuse=common+`
vec3 diffuseAt(vec4 center,float z,vec2 axis){
 bool skin=center.a<.45;
 float radius=clamp((skin?.112:.21)/units,1.2,9.);
 vec3 sigma=skin?vec3(2.8,5.6,9.8):vec3(4.,2.9,7.4);
 vec3 total=center.rgb,norm=vec3(1.);
 for(int i=-3;i<=3;i++){
  if(i==0)continue;
  float u=float(i)/3.;
  vec2 at=st+axis*pixel*sign(u)*max(1.,floor(abs(u)*radius+.5));
  vec4 tap=texture2D(sourceMap,at);
  float dz=abs(depthAt(at)-z);
  vec3 weight=exp(-sigma*u*u)*(1.-smoothstep(.035,skin?.17:.32,dz));
  if(abs(tap.a-center.a)>.08)weight=vec3(0.);
  total+=weight*tap.rgb;norm+=weight;
 }
 return mix(center.rgb,total/norm,clamp(.76*scatter,0.,1.));
}
float bilateral(float z){
 vec2 grid=st/aoPixel-.5;
 vec2 anchor=(floor(grid)+.5)*aoPixel;
 vec2 f=fract(grid);
 float sum=0.,weights=0.;
 for(int j=0;j<2;j++)for(int i=0;i<2;i++){
  vec2 at=anchor+vec2(float(i),float(j))*aoPixel;
  float delta=abs(depthAt(at)-z);
  float w=(i==0?1.-f.x:f.x)*(j==0?1.-f.y:f.y)/(1.+delta*delta*390.);
  sum+=texture2D(aoMap,at).r*w;
  weights+=w;
 }
 return mix(1.,sum/max(.00001,weights),smoothstep(.005,.15,weights));
}
void main(){
 vec4 c=texture2D(sourceMap,st);
 float z=depthAt(st);
 #ifdef HORIZONTAL
 if(c.a<.9&&z>.001)c.rgb=diffuseAt(c,z,vec2(1.,0.));
 gl_FragColor=c;
 #else
 if(c.a<.9&&z>.001&&scatter>0.)c.rgb=diffuseAt(c,z,vec2(0.,1.));
 if(amount>0.&&z>.001)c.rgb*=max(.28,1.-amount*(1.-bilateral(z)));
 gl_FragColor=vec4(c.rgb,1.);
 #include <colorspace_fragment>
 #endif
}`

export function pipeline(r,scene,cam,gl,settings){
 const type=gl.getExtension('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType
 const target=(depthBuffer=false,t=type)=>new T.WebGLRenderTarget(1,1,{type:t,depthBuffer,minFilter:T.NearestFilter,magFilter:T.NearestFilter})
 const sceneRT=target(true),temp=target(),ao=target(false,T.UnsignedByteType)
 sceneRT.depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType)
 const uniforms={pixel:{value:new T.Vector2()},aoPixel:{value:new T.Vector2()},sourceMap:{value:null},depthMap:{value:sceneRT.depthTexture},aoMap:{value:ao.texture},units:{value:1},span:{value:cam.far-cam.near},amount:{value:1},scatter:strengths}
 const pass=(fragmentShader,defines={})=>new T.ShaderMaterial({uniforms,vertexShader:vertex,fragmentShader,defines,depthTest:false,depthWrite:false})
 const low=pass(ambient,{TAPS:12}),high=pass(ambient,{TAPS:24}),x=pass(diffuse,{HORIZONTAL:1}),y=pass(diffuse)
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),y),camera=new T.Camera()
 quad.frustumCulled=false
 let failed=false
 r.debug.onShaderError=(g,program,vs,fs)=>{
  failed=true;console.error('Lighting shader',g.getProgramInfoLog(program),g.getShaderInfoLog(vs),g.getShaderInfoLog(fs))
 }
 const draw=(mat,to)=>{quad.material=mat;r.setRenderTarget(to);r.render(quad,camera)}
 const reset=()=>{r.setRenderTarget(null);strengths.value=0;r.render(scene,cam)}
 let size=''
 function fit(){
 const maxPixels=settings.mode==='high'?3600000:1900000
 const dpr=Math.min(devicePixelRatio,1.5,Math.sqrt(maxPixels/(innerWidth*innerHeight)))
 const key=[innerWidth,innerHeight,dpr,settings.mode].join('/')
 if(size===key)return
 size=key
 r.setPixelRatio(dpr);r.setSize(innerWidth,innerHeight,false)
 const w=r.domElement.width,h=r.domElement.height
 sceneRT.setSize(w,h);temp.setSize(w,h)
 const factor=settings.mode==='high'?1:.5
 ao.setSize(Math.ceil(w*factor),Math.ceil(h*factor))
 uniforms.pixel.value.set(1/w,1/h);uniforms.aoPixel.value.set(1/ao.width,1/ao.height)
 }
 function paint(stage,actors,view=cam){
 // The depth reconstruction below is orthographic only.
 if(view.isPerspectiveCamera){r.setRenderTarget(null);r.render(scene,view);return}
 if(failed||settings.compare||settings.mode==='off'||(!settings.ao&&!settings.sss))return reset()
 try{
 strengths.value=settings.sss
 uniforms.amount.value=settings.ao
 uniforms.units.value=(cam.right-cam.left)/sceneRT.width
 r.setRenderTarget(sceneRT)
 if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Incomplete scene buffer')
 r.render(scene,cam)
 if(settings.ao)draw(settings.mode==='high'?high:low,ao)
 uniforms.sourceMap.value=sceneRT.texture
 if(settings.sss){draw(x,temp);uniforms.sourceMap.value=temp.texture}
 draw(y,null)
 }catch(e){failed=true;console.warn('Using basic lighting',e)}
 if(failed){settings.failed=true;reset()}
 }
 return {fit,paint}
}

// Software path. Paired depth horizons cancel the constant slope of a plane.
// The background is processed once per depth atlas, moving figures separately.
let scratch=new Uint8ClampedArray(0)
const dx=[1,-1,0,0,1,-1,1,-1],dy=[0,0,1,-1,1,1,-1,-1]
export function shadeSoftware(rgba,depth,w,h,scale,settings,background=null){
 const amount=settings.ao,sss=settings.sss
 const rad=Math.max(2,Math.round(scale*.32)),far=Math.max(rad+1,Math.round(scale*.62))
 const hi=settings.mode==='high'
 const dirs=[[rad,0],[0,rad],[Math.round(rad*.54),Math.round(rad*.54)],[Math.round(rad*.54),-Math.round(rad*.54)]]
 if(hi)dirs.push([far,0],[0,far],[2,1],[1,-2])
 const steps=dirs.map(([x,y])=>[x+w*y,Math.hypot(x,y)/scale])
 if(sss&&scratch.length<rgba.length)scratch=new Uint8ClampedArray(rgba.length)
 const copy=scratch
 if(sss)copy.set(rgba)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
 const j=y*w+x,k=j*4,z=depth[j],a=rgba[k+3]
 if(!a||z< -500)continue
 const tissue=a===64||a===166
 if(background&&background[j]===z&&!tissue)continue
 let occlusion=0
 if(amount&&x>=far&&x<w-far&&y>=far&&y<h-far){
 for(let m=0;m<steps.length;m++){
 const offset=steps[m][0],r=steps[m][1]
 const d1=depth[j+offset]-z,d2=depth[j-offset]-z
 if(d1+d2<.02)continue
 const b=Math.max(d1,d2)
 if(b>1.18)continue
 occlusion+=Math.min(1,(d1+d2-.018)/(r+b))*(1-b/1.18)
 }
 }
 const shade=1-Math.min(.37,occlusion/steps.length*.85*amount)
 if(tissue&&sss){
 const isSkin=a===64,s=Math.min(6,Math.max(1,Math.round(scale*(isSkin?.041:.083))))
 const limit=isSkin?.145:.28
 let red=0,green=0,blue=0,weight=1
 for(let i=0;i<(hi?8:4);i++){
 const xx=x+s*dx[i],yy=y+s*dy[i]
 if(xx<0||xx>=w||yy<0||yy>=h)continue
 const b=yy*w+xx,q=b*4
 if(copy[q+3]!==a)continue
 const f=Math.max(0,1-Math.abs(depth[b]-z)/limit)
 red+=(copy[q]-copy[k])*f
 green+=(copy[q+1]-copy[k+1])*f
 blue+=(copy[q+2]-copy[k+2])*f
 weight+=f
 }
 const f=sss/weight
 rgba[k]=shade*(copy[k]+red*f*(isSkin?.59:.37))
 rgba[k+1]=shade*(copy[k+1]+green*f*(isSkin?.32:.57))
 rgba[k+2]=shade*(copy[k+2]+blue*f*(isSkin?.18:.17))
 rgba[k+3]=255
 }else{
 if(shade!==1){rgba[k]*=shade;rgba[k+1]*=shade;rgba[k+2]*=shade}
 if(tissue)rgba[k+3]=255
 }
 }
}
