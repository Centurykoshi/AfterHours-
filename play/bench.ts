import * as T from 'three'
import {profile,tools,cm,fieldBook,saveField} from './field.js'
import {fx} from './audio.js'

export function bench(host,room,id,read,share){
 const p=profile(id),book=fieldBook(room)
 const data=book[id]??={step:0,notes:[]}
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
 host.innerHTML='<div class="lab-top"><small>FIELD KIT &nbsp; / &nbsp; LANTERN QUAY</small><h2></h2></div><div class="lab-view"><canvas tabindex="0" aria-label="Evidence work surface"></canvas></div><div class="lab-tools"></div><div class="lab-status" role="status"></div><div class="lab-actions"><button class="lab-hand"></button><button class="lab-read hot">Read source</button></div>'
 const el=s=>host.querySelector(s)
 el('h2').textContent=p.name
 const canvas=el('canvas'),status=el('.lab-status'),hand=el('.lab-hand'),open=el('.lab-read')
 const scene=new T.Scene(),cam=new T.OrthographicCamera(-5,5,4,-4,.1,60)
 cam.position.set(0,-4,14);cam.lookAt(0,0,0)
 const renderer=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true})
 renderer.setPixelRatio(Math.min(1.6,devicePixelRatio));renderer.setClearColor(0x49312a)
 const light=new T.DirectionalLight(0xffe0aa,2.1);light.position.set(-4,4,9)
 scene.add(light,new T.HemisphereLight(0xfff6eb,0xb99a86,1.6))
 const cube=new T.BoxGeometry(),panel=new T.PlaneGeometry(8,5.2)
 function box(group,x,y,z,w,h,d,color){
  const m=new T.Mesh(cube,new T.MeshStandardMaterial({color,roughness:.7}))
  m.position.set(x,y,z);m.scale.set(w,h,d);group.add(m);return m
 }
 box(scene,0,0,-.58,40,36,.45,0x603e2c)
 for(let i=-7;i<=7;i++)box(scene,0,i*1.24,-.35,25,.024,.01,0x39251e)
 const frame=new T.Group();scene.add(frame)
 box(frame,0,0,-.18,8.36,5.55,.29,0x281c19)
 const drawer=new T.Group();frame.add(drawer)
 for(const x of [-4.09,4.09])box(drawer,x,0,.04,.18,5.54,.34,0x946341)
 for(const y of [-2.69,2.69])box(drawer,0,y,.04,8.32,.18,.34,0x805538)
 const sheet=(w=800,h=520)=>Object.assign(document.createElement('canvas'),{width:w,height:h})
 const base=sheet(),surface=sheet(),g=surface.getContext('2d'),b=base.getContext('2d')
 const map=new T.CanvasTexture(surface);map.colorSpace=T.SRGBColorSpace;map.minFilter=T.LinearFilter;map.generateMipmaps=false
 const face=new T.Mesh(panel,new T.MeshBasicMaterial({map}));face.position.z=.1;drawer.add(face)
 const grip=new T.Group();drawer.add(grip)
 for(const x of [-.74,.74])box(grip,x,-1.82,.25,.23,.31,.3,0xad793a)
 box(grip,0,-1.82,.45,1.73,.14,.14,0xf2be69)
 const ray=new T.Raycaster()
 let mode=0,point=null,start=null,finish=null,brush=0,flipped=false,disposed=false,anim=0,pressed=false
 const ready=()=>data.step>=p.steps
 const text=(ctx,t,x,y,size,color='#302d26',font='Georgia')=>{ctx.font='bold '+size+'px '+font;ctx.fillStyle=color;ctx.fillText(t,x,y)}
 const disk=(ctx,x,y,r,color)=>{ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()}
 const say=t=>status.textContent=t
 function remember(line){
  if(!data.notes.includes(line)){data.notes.push(line);fx('pencil');saveField(room);share?.()}
  say(line)
 }
 function compose(){
  b.fillStyle='#254940';b.fillRect(0,0,800,520)
  if(!ready()&&p.drawer&&data.step===0){
   b.fillStyle='#835135';b.fillRect(0,0,800,520)
   for(let i=0;i<340;i++){b.fillStyle='rgba(40,12,0,'+(Math.random()*.19)+')';b.fillRect(Math.random()*430,Math.random()*520,Math.random()*580,1.6)}
   b.strokeStyle='#5b3523';b.lineWidth=9;b.strokeRect(23,23,754,474)
   b.fillStyle='#b68950';b.fillRect(203,135,394,102);b.fillStyle='#efe1b8';b.fillRect(213,145,374,82)
   text(b,p.owner,236,198,27);for(const x of [224,575])disk(b,x,188,5,'#514537')
  }else if(!ready()&&p.tray){
   b.fillStyle='#a77950';b.fillRect(0,0,800,520)
   b.fillStyle='#c6a779';b.fillRect(144,63,480,381)
   b.strokeStyle='#73452e';b.lineWidth=4;b.strokeRect(144,63,480,381)
   text(b,'N. Vale',166,421,18);disk(b,719,432,25,'#3a201b');disk(b,719,432,18,'#65472c')
   b.fillStyle='#c19957';b.fillRect(687,458,60,5)
  }else if(!ready()){
   b.fillStyle=p.sealed?'#dec089':'#803f32';b.fillRect(98,43,604,434)
   if(p.sealed){
    b.fillStyle='#f0d3a0';b.beginPath();b.moveTo(98,43);b.lineTo(400,278);b.lineTo(702,43);b.fill()
    disk(b,400,258,50,'#872f25');disk(b,400,258,40,'#a13d32');text(b,'LQ',378,269,27,'#fdd69d')
   }else{
    b.strokeStyle='#d4aa62';b.lineWidth=3;b.strokeRect(129,67,543,385)
    text(b,p.owner,174,222,31,'#f5d488')
    text(b,'LANTERN QUAY   /   RECORDS',174,266,17,'#f5d488','monospace')
    b.fillStyle='#ffe4aa';b.beginPath();b.moveTo(622,477);b.lineTo(702,397);b.lineTo(702,477);b.fill()
   }
  }else{
   b.fillStyle='#182e29';b.fillRect(151,62,485,392)
   b.fillStyle='#f7ebc9';b.fillRect(144,54,480,390)
   for(let i=0;i<14;i++){b.fillStyle='#d7c7a2';b.fillRect(166,139+i*20,427,1)}
   text(b,flipped?'VERSO   /   PENCIL NOTE':p.owner,173,107,24)
   if(flipped){
    let row='',y=200
    for(const w of (p.reverse+' ').split(' ')){if((row+w).length>28){text(b,row,170,y,23);row='';y+=34}row+=w+' '}
    text(b,row,170,y,23)
    text(b,'Filed in pencil',178,404,16,'#6f7765')
   }else{
    text(b,p.name,171,176,23,'#39584e')
    text(b,'LQ    /    '+String(room.id+1).padStart(2,'0')+'    •    RECORD COPY',173,214,14,'#7c735b','monospace')
    text(b,p.micro,176,382,10,'#504637','monospace')
    b.strokeStyle='#a04635';b.lineWidth=3;b.strokeRect(434,308,151,43)
    text(b,'RECEIVED',449,337,20,'#a04635')
    text(b,'＋',141,448,16);text(b,'＋',612,448,16)
    if(p.tray||id==='lobby_frame'){b.fillStyle='#215980';b.fillRect(530,60,73,17)}
   }
   b.fillStyle='#b58e51';b.fillRect(682,192,56,142);b.fillStyle='#73562e';b.fillRect(688,200,44,125)
   for(const y of [176,350])disk(b,710,y,8,'#d6bd7c')
  }
  for(let i=0;i<4800;i++){b.fillStyle=i%2?'#190b0210':'#fffee014';b.fillRect(Math.random()*800,Math.random()*520,2,1)}
 }
 let cameraArmed=false
 function draw(){
  if(disposed)return
  g.drawImage(base,0,0)
  if(brush&&ready()){
   g.save();g.translate(710,263);g.strokeStyle='#e5dcbb';g.lineWidth=1.6
   for(let i=0;i<Math.min(brush,13);i++){g.beginPath();g.ellipse(0,0,4+2*i,7+3*i,.19,-1.9,3.7);g.stroke()}
   g.restore()
  }
  if(point){
   const {x,y}=point
   if(mode===1){
    g.fillStyle='#10072bb8';g.fillRect(0,0,800,520)
    g.save();g.beginPath();g.arc(x,y,112,0,7);g.clip();g.drawImage(base,0,0);g.fillStyle='#572ad877';g.fillRect(0,0,800,520)
    if(ready()&&!flipped)text(g,p.ink,181,284,26,'#baffe6','monospace')
    g.restore()
   }
   if(mode===2){
    g.save();g.beginPath();g.arc(x,y,103,0,7);g.clip();g.translate(x,y);g.scale(2.85,2.85);g.drawImage(base,-x,-y);g.restore()
    g.strokeStyle='#e4b466';g.lineWidth=7;g.beginPath();g.arc(x,y,103,0,7);g.stroke()
   }
   if(mode===3){g.strokeStyle='#eee4d3';g.lineWidth=3;g.beginPath();g.arc(x,y,39,0,7);g.stroke()}
  }
  if(mode===4&&start&&finish){
   const len=cm(start,finish)*20
   g.save();g.translate(start.x,start.y);g.rotate(Math.atan2(finish.y-start.y,finish.x-start.x))
   g.fillStyle='#f7c859';g.fillRect(0,-12,len,24);g.fillStyle='#31251d'
   for(let x=0;x<len;x+=5)g.fillRect(x,-12,1,x%20?5:14)
   g.restore()
   text(g,cm(start,finish).toFixed(1)+' cm',317,48,24,'#fff7e5')
  }
  if(mode===6&&ready()){
   const tilt=Math.abs(frame.rotation.y)
   const light=g.createLinearGradient(120,0,640,0)
   light.addColorStop(0,'#38170055');light.addColorStop(.55,'#fff7bd66');light.addColorStop(1,'#38170066')
   g.fillStyle=light;g.fillRect(0,0,800,520)
   g.save();g.globalAlpha=Math.min(1,Math.max(0,(tilt-.22)*5))
   g.font='bold 23px Georgia'
   g.fillStyle='#fffbe8';g.fillText(p.micro,186,327,400)
   g.fillStyle='#70513a';g.fillText(p.micro,184,325,400)
   g.restore()
  }
  map.needsUpdate=true;renderer.render(scene,cam)
 }
 function animate(){
  cancelAnimationFrame(anim)
  const before=performance.now()
  function frameAt(t){
   const a=reduced?1:Math.min(1,(t-before)/340),wave=Math.sin(a*Math.PI)
   drawer.position.y=p.drawer&&data.step?-.25*a:0
   drawer.position.z=p.drawer?.6*wave:0
   drawer.rotation.x=p.drawer?0:wave*.42
   draw()
   if(a<1)anim=requestAnimationFrame(frameAt)
  }
  frameAt(before)
 }
 function fit(){
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return
  renderer.setSize(w,h,false)
  const unit=Math.max(9.45/w,6.5/h)
  cam.left=-w*unit/2;cam.right=-cam.left;cam.top=h*unit/2;cam.bottom=-cam.top
  cam.updateProjectionMatrix();draw()
 }
 const observer=new ResizeObserver(fit);observer.observe(canvas)
 function update(){
  grip.visible=p.drawer&&!data.step
  hand.textContent=!ready()?data.step?'Lift loose lining':p.drawer?'Open drawer':p.sealed?'Break seal':'Open cover':flipped?'View front':'Turn over'
  open.disabled=!ready()
  compose();draw()
 }
 function move(){
  if(ready()){
   flipped=!flipped;fx('paper')
   if(flipped)remember(p.reverse);else say('Front of the document.')
  }else{
   data.step++;fx(p.drawer?'rock':'paper');saveField(room);share?.()
   say(ready()?'Source exposed. Read it now or examine the surface.':'An empty rectangle and a notch. What sits beneath the lining?')
  }
  cameraArmed=false;frame.rotation.set(0,0,0);mode=0;point=null;buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(!i)))
  update();animate()
 }
 hand.onclick=move
 open.onclick=()=>{if(ready())read()}
 const tips=['Tap a handle, seal or folded corner.','Sweep the beam across the paper for invisible ink.','Slide the glass over the fine print.','Brush back and forth over polished metal.','Drag between two points. Compare the width of the pale outline and the sheet.','Tap the scene to photograph this view.','Tilt the document by dragging. Turn it to read the reverse.']
 const buttons=tools.map((name,i)=>{
  const b=document.createElement('button');b.textContent=name;b.setAttribute('aria-pressed',String(i===0))
  b.onclick=()=>{
   cameraArmed=i===5
   if(!cameraArmed){
    mode=i;point=null;start=finish=null;frame.rotation.set(0,0,0)
   }
   buttons.forEach((other,j)=>other.setAttribute('aria-pressed',String(j===i)))
   say(tips[i]);draw()
  }
  el('.lab-tools').append(b);return b
 })
 function photo(){
  draw()
  const shot=sheet(560,Math.round(560*canvas.height/canvas.width))
  shot.getContext('2d').drawImage(canvas,0,0,shot.width,shot.height)
  data.photo=shot.toDataURL('image/jpeg',.77)
  if(!room.solo){
   const small=sheet(200,Math.min(220,Math.round(200*shot.height/shot.width)))
   small.getContext('2d').drawImage(shot,0,0,small.width,small.height)
   const thumb=small.toDataURL('image/jpeg',.51)
   if(thumb.length<=6200)share?.(thumb)
   else say('Photograph too detailed to share.')
  }
  fx('stamp')
  say(saveField(room)?'Photo saved in Journal → Evidence on this device.':'Storage full. Photo kept for this session.')
  canvas.animate?.([{opacity:.4},{opacity:1}],{duration:150})
 }
 function sample(e,first=false){
  const rect=canvas.getBoundingClientRect(),u=(e.clientX-rect.left)/rect.width,v=(e.clientY-rect.top)/rect.height
  if(cameraArmed){if(first)photo();return}
  if(mode===6){
   frame.rotation.set((v-.5)*.86,(u-.5)*1.32,0)
   if(ready()&&Math.abs(u-.5)>.31)remember('Raking light shows a second impression. '+p.reverse)
   draw();return
  }
  ray.setFromCamera(new T.Vector2(u*2-1,1-v*2),cam)
  const hit=ray.intersectObject(face)[0]
  if(!hit)return
  if(first&&mode>0&&mode<5)fx(mode===3?'paper':'pin')
  const x=hit.uv.x*800,y=(1-hit.uv.y)*520,prior=point
  point={x,y}
  if(mode===0&&first){
   if(ready()|| (data.step?x>640&&y>345:p.drawer?y>340&&Math.abs(x-400)<155:p.sealed?Math.hypot(x-400,y-258)<80:x>540&&y>320))move()
   else say(data.step?'A circular notch interrupts the wood grain.':p.instructions)
   return
  }
  if(mode===4){if(first)start=point;finish=point}
  if(ready()&&!flipped){
   if(mode===1&&Math.abs(y-270)<80&&x>160&&x<380)remember('UV marking · '+p.ink)
   if(mode===2&&Math.abs(y-380)<39&&x>160&&x<380)remember('Fine print · '+p.micro)
   if(mode===3&&Math.abs(x-710)<48&&Math.abs(y-263)<85){
    if(first||prior&&Math.hypot(x-prior.x,y-prior.y)>2)brush=Math.min(13,brush+1)
    if(brush===13)remember('Partial loop on the clasp. No reference print establishes identity.')
    else say('Ridges emerging · '+Math.round(100*brush/13)+'%')
   }
  }
  draw()
 }
 canvas.onpointerdown=e=>{pressed=true;canvas.setPointerCapture(e.pointerId);sample(e,true)}
 canvas.onpointermove=e=>{if(pressed||mode===1||mode===2)sample(e)}
 canvas.onpointerup=()=>{
  pressed=false
  if(!cameraArmed&&mode===4&&start&&finish){
   const d=cm(start,finish),spans=Math.abs(start.y-finish.y)<32&&Math.abs(Math.min(start.x,finish.x)-144)<31&&Math.abs(Math.max(start.x,finish.x)-624)<31
   if(spans&&Math.abs(d-24)<1.5&&(ready()||p.tray&&data.step))remember((ready()?'Document':'Pale outline')+' width · approximately 24 cm')
   else say('Measured '+d.toFixed(1)+' cm. Drag again to compare.')
  }
 }
 canvas.onpointercancel=canvas.onlostpointercapture=()=>{pressed=false}
 canvas.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();if(cameraArmed)photo();else move()}}
 say(ready()?'Review the source or use a tool.':p.instructions)
 host.refresh=()=>{
  if(disposed)return
  if(data.notes.some(n=>n.startsWith('Partial loop')))brush=13
  update()
 }
 host.refresh();fit()
 return ()=>{
  disposed=true;cancelAnimationFrame(anim);observer.disconnect()
  scene.traverse(o=>{if(o.material)o.material.dispose()})
  cube.dispose();panel.dispose();map.dispose();renderer.dispose();renderer.forceContextLoss()
 }
}
