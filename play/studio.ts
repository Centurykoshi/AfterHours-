import {renderer as cpuRenderer} from './render.js'
import * as T from 'three'
import {createCarVisual,createBikeVisual} from './vehicle-visuals.js'
import {previewDetective} from './world.js'
import {fight,shop} from './career-rules.mjs'
let renderer,previous,noGPU=false
export function studio(el,s,item,finish){
 if(previous)previous()
 if(!el)return
 const live=!!finish,scene=new T.Scene(),camera=new T.PerspectiveCamera(35,2,.01,80)
 const canvas=el.querySelector('canvas'),ctx=canvas.getContext('2d')
 if(!noGPU)try{renderer??=new T.WebGLRenderer({antialias:true,alpha:true});renderer.setSize(720,300)}catch{noGPU=true}
 const cpu=!renderer?cpuRenderer(canvas,scene,new T.OrthographicCamera()):null,empty=new T.Group()
 const sky=new Uint32Array(128).fill(live?0xffcbb5ab:0xffc7e5f3)
 camera.aspect=2.4;camera.updateProjectionMatrix()
 scene.add(new T.HemisphereLight(0xfff6df,0xb7cacc,2))
 const sun=new T.DirectionalLight(0xffedc8,2.3);sun.position.set(4,6,3);scene.add(sun)
 const resources=[]
 function shape(geo,color,x,y,z){
  const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({color}))
  resources.push(geo,mesh.material);mesh.position.set(x,y,z);scene.add(mesh);return mesh
 }
 let actor,fish,rod,line,ring
 if(live){
  scene.background=new T.Color(0xb2cccc)
  camera.position.set(0,4,7);camera.lookAt(0,0,0)
  shape(new T.BoxGeometry(40,.1,40),0x357779,0,-.2,0)
  for(let i=-8;i<=8;i++)shape(new T.ConeGeometry(.9,2+(i*i%4),6),i%2?0x254945:0x45665b,i,0,-6+i%2)
  fish=shape(new T.SphereGeometry(.3,12,8),0xf4b55a,0,.05,0);fish.scale.set(1.8,.65,.8)
  ring=shape(new T.TorusGeometry(.7,.017,5,40),0xffe7ae,0,0,0);ring.rotation.x=Math.PI/2
  rod=shape(new T.CylinderGeometry(.026,.075,1,8),0x704126,0,0,0)
  line=shape(new T.CylinderGeometry(.012,.012,1,6),0xffefd4,0,0,0)
 }else{
  const gear={...s.gear},slot=shop[item][1]
  gear[slot]=item
  const paint=shop[gear.trim][4]||shop[item][4]
  actor=slot==='car'?createCarVisual(paint,true,['sedan','estate','coupe'].indexOf(item),false):slot==='bike'?createBikeVisual(paint,false,item):previewDetective(gear)
  const box=new T.Box3().setFromObject(actor),size=box.getSize(new T.Vector3()).length()
  actor.position.sub(box.getCenter(new T.Vector3()))
  const group=new T.Group();group.add(actor);scene.add(group);actor=group
  camera.position.set(0,size*.43,size*1.72);camera.lookAt(0,0,0)
 }
 const button=el.querySelector('button'),status=el.querySelector('output')
 let held=false,log='',last=0,start=0,total=0,id,done=false
 if(button){
  button.onpointerdown=e=>{button.setPointerCapture(e.pointerId);held=true}
  button.onlostpointercapture=button.onpointercancel=button.onpointerup=()=>held=false
  button.onkeydown=e=>{if(e.code==='Space'||e.key==='Enter'){e.preventDefault();e.stopPropagation();held=true}}
  button.onkeyup=button.onblur=()=>held=false
 }
 function span(mesh,a,b){
  mesh.position.lerpVectors(a,b,.5);mesh.scale.y=a.distanceTo(b)
  mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),b.clone().sub(a).normalize())
 }
 function stop(){done=true;cancelAnimationFrame(id);resources.forEach(x=>x.dispose());previous=null}
 previous=stop
 function draw(now){
  if(done)return
  if(!el.isConnected)return stop()
  id=requestAnimationFrame(draw)
  if(now-last<32)return
  const dt=Math.min(80,now-last);last=now
  ctx.clearRect(0,0,720,300)
  if(live){
   if(held||start){
    start+=dt;if(held)total+=dt
    if(start>=(log.length+1)*500){log+=Math.min(9,Math.round(total*9/500));total=0}
   }
   const r=fight(s,s.round,log)
   if(r.broken||r.progress>=1||log.length===20){stop();finish(log.padEnd(20,'0'));return}
   const t=now*.002,x=2*Math.sin(t),z=-2.2+4*r.progress
   fish.position.set(x,.05+.09*Math.sin(t*7),z);fish.rotation.y=Math.sin(t)
   ring.position.set(x,0,z);ring.scale.setScalar(1+.19*Math.sin(t*4))
   const tip=new T.Vector3(-1.3+x*.23,2.1-r.tension,1.6)
   span(rod,new T.Vector3(-3,0,3),tip);span(line,tip,fish.position)
   status.textContent=start?(r.surge?'Surge! · ':'')+'Tension '+Math.round(r.tension*100)+'% · '+Math.round(r.progress*100)+'% reeled · '+Math.ceil(10-start/1000)+'s':'Hold to start · release to cool the line'
   el.querySelector('meter').value=r.tension

  }else if(actor)actor.rotation.y=matchMedia('(prefers-reduced-motion: reduce)').matches?.65:now*.0006
  else{canvas.hidden=true;return stop()}
  if(renderer){renderer.render(scene,camera);ctx.drawImage(renderer.domElement,0,0)}
  else{camera.updateMatrixWorld();cpu.paint(scene,empty,camera,{sky})}
 }
 id=requestAnimationFrame(draw)
}