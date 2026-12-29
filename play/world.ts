import {lightRig,fixture,collectFixtures} from './sources.js'
import {shop as outfitShop} from './career-rules.mjs'
import {atmosphere} from './atmosphere.js'
import {target as watchTarget} from './watch-rules.mjs'
import {durableSession as sessionStorage} from './local-storage.js'
import {createCarVisual,createBikeVisual} from './vehicle-visuals.js'
import {bikeScale,bikeStep,vehicleBody,vehicleDistance,outsideVehicle,closestVehicleSide,safeVehicleExit,allowVehicleStep,vehiclesOverlap,vehicleTerrainClear,validTravelDestination,canEnterVehicle} from './vehicle-collision.js'
import {profile} from './lighting.js'
import {venues} from './venues.js'
import models from './towers.js'
import {fx,tune,engine,crash,surroundings} from './audio.js'
import * as T from 'three'
import {renderer} from './render.js'
import {MURDER_CASE_ID,murderChildParent,murderParentChild,murderRoomName,murderHasScene,murderCityAnchor,childDoorAnchor,eligibleMurderMarkers,murderCanUseAnchor,murderPickBox,buildMurderScene} from './murder-scene.js'
const el=(s:string)=>document.getElementById(s)
const scene=new T.Scene(),camera=new T.OrthographicCamera(-15,15,10,-10,.1,120)
scene.background=new T.Color('#488aa3')
const actors=new T.Group(),sun=new T.DirectionalLight('#fff0cd',2.28)
sun.position.set(-12,19,9);sun.castShadow=true
Object.assign(sun.shadow.camera,{left:-23,right:23,bottom:-22,top:22,near:.1,far:65})
sun.shadow.mapSize.set(1536,1536);sun.shadow.bias=-.00035;sun.shadow.normalBias=.027
const skyFill=new T.HemisphereLight('#fff6f4','#b9a3b2',1.7)
scene.add(sun.target,actors,sun,skyFill)
camera.position.set(9,31,40);camera.lookAt(0,0,0)
const overhead=camera
const right=new T.Vector3(1,0,0).applyQuaternion(camera.quaternion)
const forward=new T.Vector3(-right.z,0,right.x)
const canvas=el('world') as HTMLCanvasElement
const eyes=new T.PerspectiveCamera(72,1,.055,110)
let first=false,yaw=0,pitch=-.13,headTurn=0,drag=null
const chase=new T.PerspectiveCamera(58,1,.08,115)
let raised=false,orbit=0,lift=0,headingLag=NaN,boom=0,steering=0,braking=false
const wrapAngle=a=>Math.atan2(Math.sin(a),Math.cos(a))
export const firstPerson=()=>!ride&&first
export const cameraLabel=()=>ride?(raised?'Close chase camera':'High chase camera'):(first?'Switch to third-person view':'Switch to first-person view')
function cameraControls(){
 canvas.style.touchAction=first||ride?'none':''
 canvas.style.cursor=first||ride?'grab':''
 canvas.dataset.view=ride?(raised?'high-chase':'chase'):first?'first':'third'
}
function followVehicle(p,t){
 const bike=ride===2,heading=actor.body.rotation.y
 if(!Number.isFinite(headingLag))headingLag=heading
 const delta=wrapAngle(heading-headingLag)
 headingLag=heading-T.MathUtils.clamp(delta*(1-t),-.31,.31)
 if(!drag){headTurn*=1-t;orbit*=1-t}
 lift+=(Number(raised)-lift)*t
 const portrait=chase.aspect<.85
 const distance=(bike?4.65:6.35)+(portrait?.7:0)+lift*2.6+Math.min(1,speedNow/18)*.85
 const angle=headingLag+headTurn,s=Math.sin(angle),c=Math.cos(angle)
 // Shorten against solid street geometry. Lift above the roof in narrow alleys.
 let clear=distance
 const minArm=bike?2.05:2.85
 for(let d=minArm;d<distance;d+=.34){
  if(!stand(p.x-s*d,p.z-c*d,false,.27)){clear=Math.max(minArm,d-.4);break}
 }
 boom=boom?Math.min(clear,boom+(clear-boom)*t):clear
 const height=(bike?2.92:3.05)+lift*2.75+orbit+(distance-boom)*.49+(rides[ride]?.spring||0)*.52
 chase.position.set(p.x-s*boom,height,p.z-c*boom)
 const ahead=(bike?1.65:2.1)+lift*.7+Math.min(speedNow,18)*.13
 chase.lookAt(p.x+s*ahead,(bike?1.28:.84)-(portrait?.60:0),p.z+c*ahead)
 chase.updateMatrixWorld()
}
export function switchView(){
 if(!state||paused()||vehiclePending)return
 if(ride){
  endLook();raised=!raised;headTurn=orbit=0;cameraControls();dirty=true;return
 }
 clearInput()
 first=!first
 yaw=actor.body.rotation.y;pitch=-.13;headTurn=0
 cameraControls()
 resize();follow(1)
}
const output=renderer(canvas,scene,camera)
const air=atmosphere(scene)
const sources=lightRig(scene,!!canvas.dataset.gpu)
let stage,maker
const pi=Math.PI
let seed=1021
function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const skinPalette=new Set(['#cd8057','#aa6041','#b36e49','#d58e60','#995333'])
const foliagePalette=new Set(['#175659','#91a743','#347552','#d59331','#d86a32','#d98529','#d36633','#d68724','#438763','#789c47','#549348','#d98187','#f4b0ad','#f6c9ac'])
const geo=new Map(),mats=new Map()
function mesh(kind,params,x,y,z,c,sx=1,sy=1,sz=1){
 const id=kind+params.join(',')
 if(!geo.has(id))geo.set(id,new T[kind+'Geometry'](...params))
 const tissue=skinPalette.has(c)?.25:foliagePalette.has(c)&&(kind==='Dodecahedron'||(kind==='Cylinder'&&params[0]<.1))?.65:0
 const key=c+'/'+tissue
 if(!mats.has(key))mats.set(key,c.startsWith('!')?new T.MeshBasicMaterial({color:c.slice(1)}):profile(new T.MeshLambertMaterial({color:c,flatShading:true}),tissue))
 const o=new T.Mesh(geo.get(id),mats.get(key));o.position.set(x,y,z);o.scale.set(sx,sy,sz)
 o.castShadow=!c.startsWith('!')&&y>.1;o.receiveShadow=true
 maker.add(o);return o
}
const box=(x,y,z,w,h,d,c)=>mesh('Box',[],x,y,z,c,w,h,d)
const ball=(x,y,z,w,h,d,c,detail=0)=>mesh('Dodecahedron',[1,detail],x,y,z,c,w,h,d)
const cyl=(x,y,z,r,h,c,n=12,k=1)=>mesh('Cylinder',[k,1,1,n],x,y,z,c,r,h,r)
const disc=(x,y,z,w,d,c)=>{let o=cyl(x,y,z,w,.016,c,22);o.scale.z=d;return o}
const timber='#693d33',choc='#412e36',navy='#263746',stone='#c7977a',cream='#ffe2aa',brass='#de953f',gold='!#ffdf82',pine='#175659',lime='#91a743',leaf='#347552',red='#bc4531',aqua='#328688'
const shade=(x,z,w,d,c='#686c47')=>disc(x,.045,z,w,d,c)
function local(x,y,z,fn,angle=0){
 const parent=maker,g=new T.Group();g.position.set(x,y,z);g.rotation.y=angle;maker.add(g);maker=g;fn(g);maker=parent;return g
}
function beam(a,b,w,c){
 const A=new T.Vector3(...a),B=new T.Vector3(...b),v=B.clone().sub(A),p=A.lerp(B,.5)
 const m=box(p.x,p.y,p.z,w,v.length(),w,c);m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());return m
}
type Rect=[number,number,number,number]
let solids:Rect[]=[],markers=[],area=-1,limits=[14,7.7,-3.25]
const block=(x,z,w,d)=>solids.push([x,z,w/2+.34,d/2+.34])
function tree(x,z,r,color){
 shade(x+.35,z-.22,1.25*r,.84*r)
 cyl(x,1.1*r,z,.21*r,2.2*r,timber,7,.67)
 for(let i of [-1,1])beam([x,r,z],[x+i*.68*r,2.02*r,z],.145*r,timber)
 for(let [a,b,d,s] of [[0,2.75,0,1.23],[.73,2.16,.08,.85],[-.79,2.22,.12,.82],[.1,2,.56,.85]]){
 const m=ball(x+a*r,b*r,z+d*r,r*s,r*s*1.08,r*s,color);m.rotation.y=rand()*pi
 }
}
function pot(x,z,c=red,y=.06){
 cyl(x,y+.23,z,.25,.46,'#ae5038',9,1.28);cyl(x,y+.45,z,.35,.1,stone)
 for(let i=-1;i<=1;i++){ball(x+i*.17,y+.59,z,.2,.23,.21,leaf);ball(x+i*.17,y+.73+rand()*.12,z+.04,.13,.14,.13,c)}
}
function windowFrame(x,y,z,w,h){
 box(x,y,z,w+.26,h+.32,.17,timber)
 fixture(box(x,y,z+.1,w,h,.08,'!#ffcf76'),'window')
 for(let i of [-1,1]){box(x+i*(w/2+.16),y,z+.08,.27,h+.2,.11,pine)
 for(let j=-2;j<3;j++)box(x+i*(w/2+.16),y+j*.2,z+.15,.25,.045,.05,aqua)}
 box(x,y,z+.15,.08,h,.06,timber);box(x,y+.1,z+.15,w,.08,.08,timber)
 box(x,y-h/2-.13,z+.12,w+.6,.15,.32,cream)
}
function cottage(x,z,i,roof,wall){
 block(x,z,6.8,5.1)
 local(x,0,z,()=>{
 box(0,1.72,0,6.55,3.44,4.9,wall)
 box(0,.28,0,6.82,.5,5.01,stone)
 for(let side of [-1,1]){
 box(side*3.18,1.87,2.45,.18,3.34,.2,timber)
 windowFrame(2.09*side,1.79,2.48,1.1,1.27)
 box(side*2.1,1,2.79,1.55,.26,.42,timber)
 for(let j=-3;j<=3;j++)ball(side*2.1+j*.195,1.21+rand()*.12,2.8,.17,.16,.19,j%2?red:lime)
 for(let a of [-1,1])local(3.3*side,0,a*1.1,()=>windowFrame(0,1.8,0,.9,1.17),side*pi/2)
 }
 for(let j=0;j<13;j++)box(0,3.43+j*.155,0,6.5,.16,4.9*(1-j/13),wall)
 for(let side of [-1,1]){
 const m=box(0,4.38,side*1.45,7.34,.29,3.74,roof);m.rotation.x=side*.64
 for(let j=-7;j<=7;j++)box(j*.48,4.52,side*1.47,.082,.111,3.72,roof).rotation.x=side*.64
 for(let a of [-1,1])box(a*3.67,4.41,side*1.45,.13,.24,3.8,timber).rotation.x=side*.64
 box(0,3.24,side*2.95,7.36,.18,.18,timber)
 }
 cyl(0,5.57,0,.155,7.55,roof).rotation.z=pi/2
 box(2.3,5.27,-.68,.7,1.92,.7,'#ac5d47');box(2.3,6.16,-.68,.87,.22,.87,cream)
 box(2.3,6.28,-.68,.59,.06,.59,choc)
 box(0,1.27,2.52,1.66,2.68,.21,timber);box(0,1.25,2.66,1.35,2.51,.14,i===1?red:pine)
 for(let j=-1;j<=1;j++)box(j*.415,1.72,2.75,.32,.74,.04,gold)
 ball(.43,1.05,2.82,.088,.088,.1,brass)
 box(0,.09,2.94,2.1,.18,.73,cream)
 for(let j=-4;j<=4;j++){const c=j%2?cream:roof;box(j*.256,2.91,2.96,.257,.12,1.12,c).rotation.x=.29;box(j*.256,2.65,3.46,.257,.25,.09,c)}
 pot(-1.18,3);pot(1.18,3,cream)
 if(i===1){
 box(0,4.32,1.65,1.8,1.18,1.24,wall)
 for(let side of [-1,1])box(side*.55,5,1.65,1.48,.16,1.66,roof).rotation.z=-side*.56
 cyl(0,4.33,2.32,.52,.18,timber,24).rotation.x=pi/2
 cyl(0,4.33,2.43,.42,.08,'!#ffe4a4',24).rotation.x=pi/2
 box(0,4.48,2.49,.055,.3,.04,choc);box(.115,4.33,2.49,.27,.05,.04,choc)
 }
 })
}
function lamp(x,z){
 cyl(x,1.38,z,.077,2.76,navy);cyl(x,.23,z,.21,.46,navy,8,.63)
 cyl(x,2.7,z,.27,.13,brass);fixture(cyl(x,3,z,.21,.55,night?gold:'#76929a',6,1.24),'lamp');cyl(x,3.41,z,.4,.3,navy,6,.1)
 ball(x,3.6,z,.075,.11,.075,brass)
}
function car(x,z){
 block(x,z,3.78,1.76)
 local(x,0,z,()=>{
 shade(.08,0,2.23,1.04,'#996e55')
 box(0,.63,0,3.86,.72,1.72,red);box(-.25,1.26,0,2.22,.8,1.54,navy)
 box(-.25,1.72,0,2.36,.17,1.67,cream)
 for(let s of [-1,1]){
 for(let k of [-1,1]){
 cyl(k*1.26,.43,s*.85,.437,.29,choc,16).rotation.x=pi/2
 cyl(k*1.26,.43,s*1.01,.22,.08,cream).rotation.x=pi/2
 box(k*.55-.25,1.31,s*.78,.95,.57,.05,'#508597')
 ball(k*1.92,.74,s*.56,.09,.17,.16,k===1?gold:red)
 }
 box(s*1.91,.35,0,.17,.15,1.8,cream)
 box(-.24,.93,s*.869,3.25,.059,.04,cream)
 }
 box(-.36,1.95,0,1.5,.36,.92,timber)
 for(let k of [-1,1])box(-.36+k*.48,1.95,0,.094,.39,.95,brass)
 },-.18)
}
const houses=[[-9,-3.9],[0,-7.45],[9,-3.9]]
function outside(id){
 limits=[14.55,8.75,-4.38]
 const season=Math.floor(id/3)
 box(0,-1.17,0,90,.1,80,['#418fa0','#416987','#268a88'][season])
 sun.color.set(['#fff0cd','#ffd9c5','#f7ebff'][season])
 sun.position.set([-12,11,-6][season],19,9)
 box(0,-.62,-1,33,1.02,24,stone)
 box(0,-.14,-1,33.2,.28,24.2,['#9daa5b','#c39b68','#78a77a'][season])
 const street=['#dcaa78','#c49c87','#e6be8b'][season]
 box(0,.016,2.63,32.9,.032,4.64,street)
 for(const [x,z] of houses){box(x,.015,(z+5)/2,2.85,.04,5-z,street)}
 box(0,.018,6,4,.04,10,street)
 for(let i=0;i<100;i++){
 const x=rand()*32-16,z=.6+rand()*4
 box(x,.044,z,.22+rand()*.48,.012,.18+rand()*.15,i%2?'#d5a06e':'#e6b884').rotation.y=rand()*.4
 }
 for(let i=-16;i<=16;i++)for(const z of [.28,5])if(Math.abs(i)>2&&Math.abs(Math.abs(i)-9)>1)box(i,.057,z,.93,.105,.21,cream)
 for(let i=-6;i<=6;i++)tree(i*2.55,-11.4,.88+rand()*.84,[lime,pine,'#d59331',leaf,'#d86a32'][Math.abs(i+id)%5])
 houses.forEach(([x,z],i)=>cottage(x,z,i,['#bf5033','#32717a','#99474a'][(i+id)%3],['#efae62','#ead39f','#da9069'][(i+id)%3]))
 for(let i of [-1,1]){
 for(let [x,z,r,c] of [[14,-3,1.35,'#d98529'],[5,-3.92,1.02,'#d36633'],[13.7,7.96,1.2,pine],[6.3,8.75,.97,'#d68724'],[15.1,1,.77,leaf]]){
 tree(i*x,z,r,c);block(i*x,z,.85,.85)
 }
 for(let j=0;j<26;j++){
 let x=i*(2.6+rand()*13),z=9.6+rand()
 ball(x,.4,z,.8,.45+rand()*.32,.66,j%3?leaf:lime)
 }
 for(let x of [4.55,12]){lamp(x*i,.1);block(x*i,.1,.2,.2)}
 for(let j=2;j<=16;j++){box(i*j,.47,10.7,.16,1,.16,timber);box(i*j,.98,10.7,.22,.12,.22,cream)}
 for(const h of [.34,.79])box(i*9,h,10.7,14,.1,.1,timber)
 for(let j=0;j<110;j++){
 const x=i*(2.5+rand()*13),z=rand()>.48?5.4+rand()*3.8:-rand()*1.8
 if(z<0&&Math.abs(x-9)<2)continue
 ball(x,.07,z,.086,.08,.11,[cream,lime,'#e99723',red][j%4])
 }
 }
 car(-9.35,6.81)
 for(const x of [8.2,10.1]){box(x,.49,6.8,.13,.99,.61,timber)}
 for(let j=-1;j<=1;j++)box(9.15,.77,6.8+j*.27,2.6,.115,.24,'#a85c32')
 for(let j=0;j<2;j++)box(9.15,1.07+j*.28,7.17,2.6,.21,.1,timber)
 block(9.15,6.8,2.6,.87)
 for(let i=0;i<15;i++)box(0,-.03,11+i*.48,3.6,.21,.444,i%2?'#925632':'#ae7445')
 for(let i=0;i<120;i++)box(rand()*43-21,-1.09,11.5+rand()*8,.2+rand()*1.24,.04,.064,'#80c0bc')
 for(let i of [-1,1]){
 for(let k=0;k<14;k++){
 let t=k/14,u=(k+1)/14
 const point=t=>[i*(.42+t*8.6),4.65-1.28*Math.sin(t*pi),-5.28+3.47*t]
 beam(point(t),point(u),.03,choc)
 const [x,y,z]=point(t);ball(x,y-.13,z,.096,.13,.096,k%3?gold:'!#fff4ca')
 }}
}
const fixtures=[[-4.6,-3.52],[4.54,-3.52],[-5.52,1.55],[5.42,1.55]]
function room(i){
 limits=[6.46,4.38,-4.44]
 const paint=['#bf7d53','#43817a','#697798','#864957','#507897','#bb7231','#51796d','#b35a71','#325569'][(i+state.id)%9],rug=['#437a77','#a93e32','#b36a37'][i]
 box(0,-.43,0,14.4,.68,10.65,timber)
 for(let k=-10;k<=10;k++)box(0,-.038,k*.5,14,.11,.486,k%2?'#bd8056':'#ca8f5e')
 box(0,2.05,-5.15,14.36,4.18,.3,paint)
 for(let x=-7;x<=7;x+=.5)box(x,.64,-4.94,.475,1.3,.15,timber)
 for(let y of [1.33,4.12])box(0,y,-4.92,14.36,.14,.26,cream)
 for(let s of [-1,1]){
 box(s*7,1.04,0,.24,2.1,10.4,paint)
 box(s*2.63,3.05,-4.71,.14,.59,.56,brass)
 fixture(cyl(s*2.63,3.12,-4.36,.31,.4,gold,8,.62),'room')
 box(s*7,2.1,0,.31,.15,10.44,timber)
 windowFrame(s*4.56,2.69,-4.91,1.77,1.65)
 for(let k of [-1,1])box(s*4.56+k*1.27,2.67,-4.6,.44,2.51,.21,rug)
 box(s*4.2,.24,5,5.67,.48,.24,timber)
 }
 box(0,.04,.1,6.7,.03,5.28,rug);box(0,.06,.1,6.25,.02,4.9,cream);box(0,.078,.1,6,.02,4.64,rug)
 for(let k=-2;k<=2;k++)box(k*1.03,.099,.12,.61,.02,.61,'#dfa963').rotation.y=pi/4
 box(0,.07,4.7,2.72,.08,.75,stone)
 if(i===0){
 box(0,.49,-3.36,3.8,.92,2.82,timber);box(0,1,-3.36,3.83,.29,2.83,cream)
 box(0,1.21,-2.89,3.91,.22,1.92,rug);box(0,1.37,-4.32,2.93,.31,.67,'#fff0d2')
 block(0,-3.36,3.9,2.82)
 }else{
 box(0,.65,-4.18,4.33,1.29,1.37,timber)
 for(let j=0;j<8;j++)box(j*.47-1.65,1.54,-4.2,.35,.36+rand()*.44,.5,[cream,red,pine][j%3])
 block(0,-4.18,4.33,1.37)
 }
 box(0,2.89,-4.86,2.63,1.67,.23,brass);box(0,2.89,-4.72,2.36,1.45,.16,navy)
 cyl(.57,3.12,-4.6,.36,.08,gold).rotation.x=pi/2
 for(let k=-1;k<=1;k++)cyl(k*.58,2.63,-4.57,.54,.86,pine,5,.02).scale.z=.14
 fixtures.forEach(([x,z],k)=>{
 block(x,z,2.27,1.35)
 local(x,0,z,()=>{
 box(0,.61,0,2.24,1.19,1.28,k%2?timber:paint);box(0,1.24,0,2.39,.19,1.46,'#885236')
 for(let y of [.34,.87]){
 box(0,y,.66,2.06,.45,.1,k%2?'#955736':timber);ball(0,y,.77,.1,.1,.1,brass)}
 if(k===0){
 for(let j=0;j<3;j++)box(-.06,1.36+j*.052,.14,1.13,.043,.72,cream).rotation.y=j*.24
 cyl(.76,1.7,-.27,.059,.76,brass);cyl(.76,2.06,-.27,.39,.44,gold,9,.62)
 }else if(k===1){
 box(0,1.74,0,1.66,.84,.69,red);box(0,1.74,.37,1.51,.68,.07,navy)
 for(let j=0;j<7;j++)box(-.61+j*.116,1.74,.43,.058,.49,.04,brass)
 for(const a of [.32,.58])cyl(a,1.67,.47,.111,.13,cream).rotation.x=pi/2
 box(.46,1.98,.45,.41,.07,.09,gold)
 }else if(k===2){
 box(0,1.66,0,1.7,.64,.99,'#a9562b');box(0,1.98,0,1.76,.12,1.03,stone)
 for(let s of [-1,1])box(.61*s,1.72,0,.12,.77,1.06,choc)
 box(0,1.74,.53,.28,.28,.09,brass)
 }else{
 for(let j=0;j<7;j++)box(j*.241-.74,1.68,0,.215,.69+rand()*.53,.69,[navy,red,cream,pine][j%4])
 }
 })
 })
 for(let s of [-1,1]){pot(6.13*s,-.61,cream);pot(6.18*s,3.71)}
}
function detective(girl){
 maker=actors
 const coat=girl?'#ec9a23':'#21627a',skin=girl?'#cd8057':'#aa6041',hair=girl?'#4e262a':'#292434'
 let head,helmet,specs
 const fabric=[],scarves=[]
 const limbs=[]
 const body=local(0,0,0,()=>{
 shade(0,0,.57,.39,'#725442')
 for(let s of [-1,1]){
 const leg=local(s*.166,.72,0,()=>{
 box(0,-.28,0,.225,.61,.26,navy)
 box(0,-.55,.06,.27,.23,.42,choc)
 })
 const arm=local(s*.398,1.23,0,()=>{
 fabric.push(cyl(0,-.25,0,.134,.53,coat,8,1.1))
 ball(0,-.56,0,.124,.15,.13,skin)
 cyl(0,-.46,0,.145,.1,choc,8)
 })
 arm.rotation.z=s*.12;limbs.push(leg,arm)
 }
 fabric.push(cyl(0,.97,0,.419,.87,coat,10,.79))
 cyl(0,.91,0,.411,.092,choc,10,.96)
 box(0,.91,.39,.13,.1,.033,brass)
 for(let y of [.72,1.05,1.18])ball(.07,y,.388,.035,.035,.04,choc)
 scarves.push(cyl(0,1.37,0,.354,.21,girl?red:cream),box(-.17,1.19,.35,.143,.44,.08,girl?red:cream))
 scarves[1].rotation.z=-.28
 head=local(0,0,0,()=>{
 ball(0,1.82,.035,.47,.523,.442,skin,1)
 ball(0,1.98,-.104,.51,.49,.467,hair,1)
 for(let s of [-1,1]){
 ball(.16*s,1.83,.445,.045,.069,.041,'#271e29')
 ball(.44*s,1.8,.03,.089,.137,.108,skin)
 if(girl)ball(.388*s,1.94,.123,.149,.37,.234,hair,1)
 }
 specs=local(0,1.83,.486,()=>{
  for(const side of [-1,1]){
   cyl(side*.16,0,0,.138,.044,brass,12).rotation.x=pi/2
   cyl(side*.16,0,.026,.112,.018,navy,12).rotation.x=pi/2
   beam([side*.28,0,0],[side*.46,0,-.43],.028,brass)
  }
  box(0,0,0,.12,.035,.034,brass)
 })
 specs.visible=false
 ball(.019,1.74,.477,.063,.059,.05,skin)
 if(girl){
 ball(-.14,2.17,.3,.36,.171,.17,hair,1).rotation.z=.23
 ball(0,2.29,-.45,.28,.26,.31,hair,1)
 cyl(0,2.28,-.42,.282,.08,red)

 }else{
 cyl(0,2.21,0,.64,.089,navy,16);cyl(0,2.391,0,.473,.37,navy,12,.88);cyl(0,2.31,0,.482,.106,brass)
 ball(0,1.61,.313,.298,.13,.131,hair)
 }
 })
 if(girl)box(.409,.822,.151,.21,.42,.42,timber)
 helmet=local(0,0,0,()=>{
  ball(0,1.95,-.03,.543,.545,.548,navy,2)
  cyl(0,1.89,-.03,.548,.08,cream,20)
  ball(0,1.91,.216,.52,.27,.414,'#243f50',2)
  ball(0,1.985,.239,.496,.11,.398,'#7193a0',1)
  cyl(0,1.64,0,.468,.194,navy,18,.91)
  box(0,1.83,-.566,.193,.053,.028,red)
  for(const s of [-1,1])ball(s*.517,1.89,.045,.053,.086,.085,brass)
 })
 helmet.visible=false
 })
 const shadow=body.children[0],rig=new T.Group()
 rig.add(...body.children.slice(1));body.add(rig)
 for(const o of [...fabric,...scarves,...specs.children])o.userData.original=o.material
 return {body,limbs,shadow,rig,head,helmet,fabric,scarves,specs}
}
export function previewDetective(gear){
 const old=maker,person=detective(me===0)
 person.body.removeFromParent();maker=old
 for(const o of person.fabric)dye(o,outfitShop[gear.coat][4])
 for(const o of person.scarves)dye(o,outfitShop[gear.scarf][4])
 person.specs.visible=gear.eyes!=='bare'
 for(const i of [0,3])dye(person.specs.children[i],gear.eyes==='shades'?choc:null)
 return person.body
}
const people=[detective(true),detective(false)]
let equipment={car:'sedan',bike:'moto',trim:'brass'}
const paintFor=id=>outfitShop[equipment.trim][4]||outfitShop[id][4]
const dyed=new Map()
function dye(o,color){
 if(!color){o.material=o.userData.original;return}
 if(!dyed.has(color)){const mat=o.userData.original.clone();mat.color.set(color);dyed.set(color,profile(mat,0))}
 o.material=dyed.get(color)
}
export function dress(gear){
 for(const person of people){
  const own=person===actor
  for(const o of person.fabric)dye(o,own&&outfitShop[gear.coat][4])
  for(const o of person.scarves)dye(o,own&&outfitShop[gear.scarf][4])
  person.specs.visible=own&&gear.eyes!=='bare'
  for(const i of [0,3])dye(person.specs.children[i],gear.eyes==='shades'?choc:null)
 }
 for(const [i,slot] of [[1,'car'],[2,'bike']]){
  const r=rides[i]
  if(equipment[slot]===gear[slot]&&equipment.trim===gear.trim)continue
  r.obj?.removeFromParent();r.obj=null
  r.label=outfitShop[gear[slot]][0]
 }
 const remodel=['wall','cover','display'].some(k=>equipment[k]!==gear[k])
 equipment={...gear}
 if(remodel&&area===3){resetStage();myHouse();batch()}
 dirty=true
 if(state)signs()
}
let me=0,state=null,partner=null,send,inspect,actor=people[0],moving=false
let goal=null,path=[],auto=null,near=null,zoom=1,dirty=true,steps=0,lastSent=0,lastPos='',areaSerial=0
const pointer=new T.Vector3(),focus=new T.Vector3(),target=new T.Vector3(),keys=new Set<string>()
const names=[['Marigold Villa','Clock House','Rose Cottage'],['Chef’s House','Radio House','Hotel Annex'],['Boat House','Customs House','Pilot’s Lodge']]
names.push(['Reel House','Projection Booth','Ticket Office'],['Ice Lodge','Boiler House','Pier Office'],['Mail Depot','Station House','Fruit Market'],['Glass Gallery','Pump House','Map Archive'],['Jasmine Hall','Photo Studio','Bridal Suite'],['Boat Shed','Light Station','Old Clinic'])
names.push(['Cinema side office','Archive workroom','Restoration office'])
names.push(['Portrait Gallery','Pier Workshop','Trust Office'],['Ferry Office','Pump Room','Rescue Post'],['Weather Station','Cab Landing','Dispatch Office'])
names.push(['Supper Club','Hotel Pantry','Porter’s Lodge'],['Copy Room','Print Shop','Locker Office'])
const objectNames=['Desk','Radio','Trunk','Books']
const isMurderCase=()=>state?.id===MURDER_CASE_ID&&!!state?.story
let murderGeometry=null
const towers=models.map(groups=>Object.entries(groups).map(([c,points])=>{
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(points,3));g.computeVertexNormals()
 const m=new T.MeshLambertMaterial({color:c,side:T.DoubleSide})
 return [g,m]
}))
const lots=[],parks=[],streets=[],locals=[],pets=[],pebbles=[],traffic=[]
let torch=false,turnSignal=0,reversing=false,blackout=null,doorGlow=null
const dawnFog=new T.Fog('#bfd0d6',4,46)
const sunset=new T.Color('#ffab69'),moon=new T.Color('#8ebaff')
const pavement=new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,specular:0x535869,shininess:33})
let damage=0,ride=0,speedNow=0,hour=8,hygiene=85,rest=90,handle,centerX=1e4,centerZ=1e4,night=false
let vx=0,vz=0,walkTo=null,freeze='',lastTime=0,stamp=0
const rides=[null,{id:1,x:-5,z:5.7,angle:pi/2,label:'Car',owner:null},{id:2,x:5,z:5.8,angle:1.2,label:'Bike',owner:null},{id:3,x:0,z:7.8,angle:pi/2,label:'Car 2',owner:null}]
const shared=()=>!!state&&!state.solo
const sharedReady=()=>shared()&&Array.isArray(state.vehicles)
const availableRides=()=>shared()?rides.slice(1).filter(v=>state.vehicles?.some(r=>r.id===v.id)):rides.slice(1,3)
const isCar=id=>id>0&&id!==2
let vehiclePending=null,lastMovementReceiptSeq=-1
function stopMotion(){goal=null;path=[];auto=null;vx=vz=0;speedNow=0;freeze='';moving=false;keys.clear();stick=[0,0];joy.firstElementChild.style.transform=''}
const home=[0,18],hub=[0,3],village=['West End','Harbour','Old Town','Lantern Quay','Market','East Bank','Orchard']
const district=(x,z)=>Math.hypot(x-32,z-20)<11?"Lotus Pond":(z<-34?'North ':z>34?'South ':'')+village[Math.round(x/64)+3]
const dist=(x,z)=>Math.hypot(x-actor.body.position.x,z-actor.body.position.z)
const nearBy=(x,z)=>Math.abs(x-centerX)<36&&Math.abs(z-centerZ)<35
const animalNames=['Mochi','Biscuit','Saffron','Pip','Coco','Milo','Pebble','Bean']
const residents=['Meera','Roshan','May','Anil','Lily','Zain','Joan','Vik','Ari','Rani','Kiran','Juno','Ash','Rhea']
const coatColors=['#b44938','#df9e35','#46708c','#995586','#407c63','#ae5d44']
for(let i=-6;i<=6;i++)for(let j=-5;j<=5;j++){
 const x=i*32,z=j*24,k=(i+6)*11+j+5
 streets.push({x,z,k})
 if(k%7===0&&x!==0||i===1&&j===1||i===-1&&j===-1)parks.push({x,z:z-6,k})
 else for(let s of [-1,0,1]){
 const X=x+s*9,Z=z-6
 if(i===0&&j===0)continue
 lots.push({x:X,z:Z,k:k*3+s+1,tower:(i||j!==1)&&(k+s)%4===0})
 }
 locals.push({x:x+3,z:z-.4,base:x+3,k,name:residents[k%residents.length],kind:'person'})
 pets.push({x:x-3,z:z+9,base:x-3,k,name:animalNames[k%8],kind:k%2?'cat':'dog'})
 pebbles.push({x:x+2,z:z+4,dx:0,dz:0})
 if(i%3===0&&j%2!==0)traffic.push({x,z:z+3,k})
}
for(const car of traffic)car.lane=traffic.filter(c=>c!==car&&c.z===car.z)
const neighbours=locals.filter(r=>r.k%3!==0).map(r=>({...r,kind:'person',name:residents[(r.k+4)%14],x:r.base-4,base:r.base-4,friend:r}))
const pedestrians=[...locals,...pets,...neighbours]
const movingObjects=[...pedestrians,...pebbles,...traffic,...rides.slice(1)]
const dynamic=new T.Group()
actors.add(dynamic)
const silver='#cccebf',rubber='#1e2430'
function parked(x,z,color,own=false,model='sedan'){
 const variant=own?['sedan','estate','coupe'].indexOf(model):Math.max(0,coatColors.indexOf(color))%3
 const g=createCarVisual(color,own,variant,night);g.position.set(x,0,z);maker.add(g);return g
}
let shake=0,cooldown=0,bump=0
function impact(force){
 if(force<2.4||cooldown>0)return
 cooldown=.62;shake=Math.min(.2,force*.012);bump=.18
 const glass=isCar(ride)&&force>=8.5&&!damage&&!shared()&&!demo
 crash(force,glass)
 if(glass){
 damage=1
 rides[ride].obj?.traverse(o=>{if(o.name==='windshield')o.visible=false})
 }
 const flash=el('impact')
 flash.classList.remove('hit');void flash.offsetWidth;flash.classList.add('hit')
 if(glass)handle('damage',null)
}
function decayImpact(dt){
 shake*=Math.exp(-dt*10);bump*=Math.exp(-dt*12);cooldown=Math.max(0,cooldown-dt)
}
function landscape(x,z,r,color){
 const kind=Math.abs(Math.round(x*5+z*17))%5
 if(!kind){tree(x,z,r,color);return}
 shade(x+.2,z,1.31*r,.94*r)
 local(x,0,z,g=>{
 g.scale.setScalar(r)
 cyl(0,1.32,0,.18,2.64,timber,7,.64)
 if(kind===1){
 for(let i=0;i<3;i++)cyl(0,1.63+i*.86,0,1.36-i*.23,2.34,[pine,leaf,'#438763'][i],8,.06)
 }else if(kind===2){
 ball(0,2.65,0,.89,2.1,.84,'#789c47');ball(.14,3.16,.35,.54,1.52,.51,lime)
 }else if(kind===3){
 for(let i=0;i<6;i++){
 const a=i*pi/3
 const o=ball(Math.cos(a),3.04,Math.sin(a),1.45,.29,.58,i%2?leaf:'#549348')
 o.rotation.order='YXZ';o.rotation.y=-a;o.rotation.z=-.23
 }
 }else{
 for(let i=-1;i<=1;i++){
 beam([0,1.41,0],[i,2.66,0],.139,timber)
 ball(i*.88,3.21-Math.abs(i)*.55,.18*i,1.02,1.07,1.03,i?'#d98187':'#f4b0ad')
 }
 for(let j=0;j<6;j++)ball(Math.sin(j)*1.46,.079,Math.cos(j*7),.129,.04,.092,'#f6c9ac')
 }
 })
}
function lights(x,z,k){
 const c=night?gold:'#82969a'
 if(k%3===0)lamp(x,z)
 else{
 cyl(x,1.76,z,.072,3.53,navy);cyl(x,.24,z,.192,.46,navy,9,.69)
 if(k%3===1){
 for(const s of [-1,1]){
 beam([x,2.93,z],[x+s*.52,3.43,z],.092,brass)
 fixture(ball(x+s*.52,3.57,z,.265,.31,.265,c),'twin')
 }
 }else{
 beam([x,3.43,z],[x,3.74,z+.85],.11,navy)
 box(x,3.76,z+.98,.47,.12,1.14,navy);fixture(box(x,3.65,z+.98,.39,.12,.94,c),'lamp')
 }
 }
}
function streetProps(x,z,k){
 if(k%2===0){
 for(let s of [-1,1])box(x+s*.95,.34,z,.1,.7,.46,navy)
 for(let j=-1;j<=1;j++)box(x,.67,z+j*.22,2.37,.1,.205,'#a4613b')
 for(let j=0;j<2;j++)box(x,1+j*.24,z+.31,2.37,.17,.07,timber)
 }else{
 box(x,.68,z,.88,1.36,.79,red);cyl(x,1.4,z,.6,.19,navy,8);box(x,1.09,z-.41,.62,.115,.04,navy)
 }
 pot(x+1.68,z,k%3?red:brass)
}
function bike(){
 const g=createBikeVisual(paintFor(equipment.bike),night,equipment.bike);maker.add(g);return g
}
function pet(cat){
 const c=cat?'#e48a37':'#975438'
 return local(0,0,0,()=>{
 shade(0,0,.39,.56,'#776249')
 box(0,.4,0,.46,.43,.82,c);box(0,.68,.36,.56,.52,.48,c)
 for(let s of [-1,1]){
 for(let k of [-1,1])box(s*.16,.17,k*.26,.14,.32,.15,cream)
 box(s*.13,.71,.61,.061,.078,.04,choc)
 if(cat)cyl(.17*s,.99,.4,.15,.24,c,4,.01)
 else box(.31*s,.64,.34,.13,.44,.27,choc)
 }
 box(0,.56,.63,.22,.15,.12,cream);box(0,.61,.7,.1,.07,.06,choc)
 beam([0,.46,-.33],[.13,.94,-.64],.1,c).name='tail'
 })
}
function citizen(k){
 return local(0,0,0,g=>{
 const arms=[],legs=[];g.userData={arms,legs}
 shade(0,0,.5,.33,'#766257')
 const c=coatColors[k%6],skin=['#b36e49','#d58e60','#995333'][k%3],hair=k%2?choc:navy
 for(let s of [-1,1]){
 legs.push(local(s*.17,.71,0,()=>{box(0,-.33,0,.24,.68,.29,navy);box(0,-.61,.06,.25,.17,.35,choc)}))
 arms.push(local(s*.39,1.32,0,()=>{box(0,-.28,0,.16,.6,.26,c);ball(0,-.59,0,.106,.12,.12,skin)}))
 box(s*.16,1.69,.39,.07,.09,.06,choc)
 }
 cyl(0,1,0,.4,.86,c,8,.83);ball(0,1.72,0,.444,.485,.416,skin)
 ball(0,1.95,-.08,.47,.36,.45,hair)
 if(k%2)cyl(0,2.1,0,.59,.09,brass)
 else ball(.21,2.24,-.1,.24,.25,.2,hair)
 })
}
function garden(x,z){
 disc(x,.028,z,10.3,5.17,'#dfc38b');disc(x,.055,z,9.7,4.75,'#3c9aa6')
 for(let i=0;i<19;i++){
 const X=x+Math.sin(i*2.4)*7,Z=z+Math.cos(i*3.7)*2.7
 box(X,.073,Z,1.21,.02,.095,'#8ecdc6')
 if(i%4===0){disc(X,.11,Z,.51,.31,leaf);ball(X,.19,Z,.16,.13,.16,'#fcb9aa')}
 }
 for(let i of [-1,1]){tree(x+i*11,z,1.17,pine);tree(x+i*7,z-5,1.32,lime)}
 box(x,.17,z+4.29,3,.28,3,timber)
 for(let j=0;j<6;j++)box(x,.32,z+3.05+j*.48,3,.05,.448,stone)
 for(const i of [-1,1])cyl(x+i*1.35,.56,z+3,.12,1.1,timber)
 beam([x+1,.35,z+4.4],[x+.65,1.83,z+2.1],.06,choc)
 beam([x+.65,1.83,z+2.1],[x+.6,.09,z+1.6],.015,cream)
 ball(x+.6,.13,z+1.6,.11,.14,.11,red)
}
// Stream complete street blocks in front of the camera. Meshes stay resident in the overlap.
const chunks=new Map()
const stoneMat=profile(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),0,true)
const glowMat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
function mergeBlock(root){
 collectFixtures(root)
 if(!canvas.dataset.gpu)return
 root.updateMatrixWorld(true)
 const parts=[[],[],[]]
 root.traverse(o=>{if(o.isMesh)parts[o.userData.rainRoad?2:o.material.isMeshBasicMaterial?1:0].push(o)})
 root.clear()
 parts.forEach((list,i)=>{
 if(!list.length)return
 const count=list.reduce((n,o)=>n+(o.geometry.index||o.geometry.attributes.position).count,0)
 const tissue=new Float32Array(count)
 const pos=new Float32Array(count*3),col=new Float32Array(count*3),norm=new Float32Array(count*3)
 let j=0
 const p=new T.Vector3(),n=new T.Vector3(),N=new T.Matrix3()
 for(const o of list){
 const g=o.geometry,c=o.material.color
 N.getNormalMatrix(o.matrixWorld)
 for(let k=0;k<(g.index||g.attributes.position).count;k++){
 const index=g.index?g.index.getX(k):k
 p.fromBufferAttribute(g.attributes.position,index).applyMatrix4(o.matrixWorld)
 n.fromBufferAttribute(g.attributes.normal,index).applyNormalMatrix(N)
 p.toArray(pos,j);n.toArray(norm,j)
 tissue[j/3]=o.material.userData.profile||0
 const occlusion=(i||n.y>.85?1:.72+.28*Math.min(1,Math.max(0,p.y)*.65))
 col[j++]=c.r*occlusion;col[j++]=c.g*occlusion;col[j++]=c.b*occlusion
 }
 }
 const g=new T.BufferGeometry()
 if(!i)g.setAttribute('tissue',new T.BufferAttribute(tissue,1))
 for(const [key,buf] of [['position',pos],['normal',norm],['color',col]])g.setAttribute(key,new T.BufferAttribute(buf,3))
 const mesh=new T.Mesh(g,i===2?pavement:i?glowMat:stoneMat)
 mesh.castShadow=!i;mesh.receiveShadow=i!==1;mesh.userData.packed=true;root.add(mesh)
 })
}
function stream(){
 const p=actor.body.position
 centerX=p.x;centerZ=p.z
 const portrait=Math.max(1,innerHeight/innerWidth)
 const reachX=49,reachZ=Math.max(58,Math.min(114,portrait*26+24))
 for(const [k,group] of chunks){
 const tile=streets[k]
 if(Math.abs(tile.x-p.x)>reachX+10||Math.abs(tile.z-p.z)>reachZ+10){
 stage.remove(group);group.traverse(o=>{if(o.userData.packed)o.geometry.dispose()});chunks.delete(k)
 }}
 for(const tile of streets){
 if(chunks.has(tile.k)||Math.abs(tile.x-p.x)>reachX||Math.abs(tile.z-p.z)>reachZ)continue
 const blockGroup=new T.Group()
 maker=blockGroup;seed=tile.k*911+5;buildBlock(tile)
 mergeBlock(blockGroup);blockGroup.matrixAutoUpdate=false
 stage.add(blockGroup);chunks.set(tile.k,blockGroup)
 }
 maker=stage
}
function town(){
 stage.userData.town=true
 limits=[207,131,-131]
 box(0,-.18,0,416,.34,264,'#91ad6b')
 for(const s of [-1,1]){
 box(207*s,.42,0,.44,.86,264,timber);box(0,.42,131*s,416,.86,.44,timber)
 box(207*s,.94,0,.51,.19,264,cream);box(0,.94,131*s,416,.19,.51,cream)
 }
 stream()
}
function neighbourhood(x,z,k,h){
 const zone=Math.round(x/64)+3
 if(zone===0){ // West End repairs and boarded tenements
  for(let i=-1;i<=1;i++)box(x+2.12,1.76+i*.47,z+2.93,1.82,.24,.085,timber).rotation.z=.16*i
  if(k%2)for(const s of [-1,1]){
   cyl(x+s*3.2,h*.52,z+3,.055,h*1.04,brass)
   beam([x-s*3.2,.31,z+3],[x+s*3.2,h,z+3],.055,brass)
  }
 }else if(zone===1){
  const y=h-.18
  box(x,y,z+2.9,7.08,.39,.28,pine)
  for(let i=-2;i<=2;i++)box(x+i*1.29,y,z+3.07,.58,.09,.07,cream)
  cyl(x,y+.45,z+3,.49,.13,red,12).rotation.x=pi/2
  cyl(x,y+.45,z+3.08,.29,.13,cream,12).rotation.x=pi/2
 }else if(zone===2||zone===3){
  if(k%3===1){
   beam([x-4.9,3.6,z+2.99],[x+4.9,3.6,z+2.99],.025,choc)
   for(let i=-2;i<=2;i++){
    box(x+i*.94,3.22,z+3,.71,.75,.055,i%2?cream:coatColors[k%6]).rotation.z=.06*i
    if(i%2)box(x+i*.94,3.44,z+3,1.01,.29,.06,cream)
   }
  }else for(let s of [-1,1])box(x+2.13*s,1,z+3.02,1.65,.29,.45,timber)
 }else if(zone===4){
  for(let i=-5;i<=5;i++)box(x+i*.58,2.92,z+3.07,.58,.16,1.06,i%2?cream:red).rotation.x=.27
 }else if(zone===5){
  for(let i=-1;i<=1;i++)box(x+i*1.8,h+1.84,z-.2,1.63,.14,2.2,'#31576c').rotation.x=.34
 }else{
  for(const s of [-1,1])for(let i=-1;i<=1;i++)ball(x+2.12*s+i*.47,1.32,z+3,.31,.26,.23,i?leaf:red)
 }
}
const shopMotion=[]
function animateStreet(now,dt){
 const old=maker;maker=dynamic
 let count=0
 for(const v of venues){
  if(dist(v.x,v.z)>20||count===3)continue
  if(!shopMotion[count]){
   const shutters=[],drapes=[]
   const root=local(0,0,0,()=>{
    for(const s of [-1,1]){
     shutters.push(box(s*2.21,1.61,3.01,1.64,1.79,.083,pine))
     drapes.push(box(s*2.72,1.63,2.96,.36,1.57,.06,red))
    }
   })
   shopMotion.push({root,shutters,drapes,clerk:citizen(v.id)})
  }
  const entry=shopMotion[count++],open=hoursFor(v).open
  if(entry.id!==v.id){entry.id=v.id;entry.amount=open?0:1}
  entry.amount+=(Number(!open)-entry.amount)*(1-Math.exp(-dt*2.8))
  const a=entry.amount
  entry.root.visible=true;entry.root.position.set(v.x,0,v.z)
  entry.shutters.forEach(o=>{o.visible=a>.018;o.scale.y=1.79*a;o.position.y=2.51-.9*a})
  entry.drapes.forEach((o,i)=>{o.rotation.z=.085*Math.sin(now*.0018+i+v.id)})
  entry.clerk.visible=a>.025&&a<.97
  if(entry.clerk.visible){
   entry.clerk.position.set(v.x+2.18,0,v.z+3.98);entry.clerk.rotation.y=pi
   entry.clerk.userData.arms[0].rotation.x=-2.2+a
  }
 }
 for(let i=count;i<shopMotion.length;i++)shopMotion[i].root.visible=shopMotion[i].clerk.visible=false
 maker=old
}
function buildBlock(tile){
 for(const {x,z,k} of [tile]){

 const wet=weatherNow()===1
 box(x,0,z+3,32,.025,6.4,wet?'#414e60':'#636573').userData.rainRoad=wet
 if(k%4===1&&x< -50){
  for(const i of [-1,1]){box(x+i*5,.55,z+8.7,2.7,1.1,1.12,timber);box(x+i*5,.6,z+8.7,.15,1.18,1.18,brass)}
 }else if(x>=96&&k%3===1){for(const i of [-1,1])pot(x+i*6,z+7.9,red)}
 box(x+16,0,z,6.4,.026,24,wet?'#414e60':'#636573').userData.rainRoad=wet
 for(let s of [-1,1]){
 box(x,.025,z+3+s*3.8,25.6,.055,1.23,'#d5bd9e')
 if(s===1)for(let i=0;i<6;i++)box(x-11+i*4.4,.036,z+3,2.1,.02,.09,cream)
 for(let i=0;i<5;i++)box(x+s*11.7,.042,z+.9+i*1.05,1.55,.02,.44,cream)
 lights(x+s*12,z-.6,k)
 
 landscape(x+s*10,z+10,1.03,[pine,leaf,lime,'#cb6e34'][(k+s+4)%4])
 }
 if(x===0&&z===24)local(2,0,21.62,()=>{
  box(0,.66,0,1.6,1.27,.74,pine);box(0,1.33,0,1.8,.14,.86,timber)
  for(const s of [-1,1])cyl(s*.71,1.95,0,.044,1.3,brass)
  cyl(0,2.63,0,1.27,.61,red,8,.3)
  for(let i=-1;i<=1;i++)cyl(i*.31,1.55,0,.1,.29,cream)
 })
 if(x===64&&z===24)local(x,0,z+8.35,()=>{
  box(0,.56,0,4.2,1.1,1.38,timber);box(0,1.12,0,4.45,.13,1.54,stone)
  for(let i of [-1,1])cyl(i*1.91,1.46,0,.08,2.92,choc)
  for(let i=-4;i<=4;i++){
   box(i*.52,2.8,0,.526,.15,2.3,i%2?cream:red).rotation.x=-.13
   box(i*.52,2.53,-1.1,.526,.3,.08,i%2?cream:red)
   ball(i*.38,1.28,.04,.14,.105,.53,i%2?aqua:cream)
  }
  for(const side of [-1,1])fixture(ball(side*1.58,2.25,-.91,.16,.21,.16,night?gold:cream),'market')
  local(0,0,.98,()=>{citizen(8).rotation.y=pi})
 })
 streetProps(x+4,z+8.3,k)
 if(k%8===0){
  local(x+4.6,.03,z+8.29,()=>{
   const guest=citizen(k);guest.rotation.y=pi
   guest.userData.legs.forEach(l=>l.rotation.x=-1.27)
   guest.userData.arms.forEach(l=>l.rotation.x=-1.19)
   box(0,1.16,-.6,.88,.49,.035,cream).rotation.x=.33
   box(0,1.17,-.63,.03,.48,.024,timber).rotation.x=.33
  })
 }
 if(k%3===0&&k%2===1){
  const cat=pet(true);cat.position.set(x+8,1.77,z+5.15);cat.scale.set(.82,.48,.88)
  cat.rotation.y=.95
 }
 if(k%3===0)parked(x+8,z+5.15,coatColors[k%5])
 }
 for(const {x,z} of parks)if(x===tile.x&&z===tile.z-6)garden(x,z)
 for(const {x,z,k,tower} of lots){
 if(Math.abs(tile.x-x)>10||z!==tile.z-6)continue
 box(x+.18,.036,z+.16,7.32,.028,5.92,"#657a50")
 const venue=venues.find(v=>v.x===x&&v.z===z)
 if(venue)shop(venue)
 else if(!x&&z===18){
 cottage(x,z,1,'#296275','#ffcf8d');box(x,.04,z+4,2.5,.08,4,stone)
 for(const s of [-1,1]){pot(s*2.4,z+4.3);box(s*3.5,.37,z+4.5,1.7,.74,.14,cream)}
 }else if(tower){
 for(let [g,m] of towers[k%3]){
 const o=new T.Mesh(g,m);o.position.set(x,0,z);o.castShadow=true;o.receiveShadow=true;maker.add(o)
 }
 }else{
 const h=3.25+(k%3)*.56,c=['#f3bd86','#b9b99e','#d48562','#9fbcc4','#dcaa8e'][k%5]
 box(x,h/2,z,6.8,h,5.4,c)
 box(x,1.18,z+2.73,1.5,2.36,.14,navy)
 box(x,.07,z+3.7,1.8,.13,2.1,stone)
 for(let s of [-1,1]){
 fixture(box(x+2.12*s,1.82,z+2.73,1.37,1.55,.12,night?gold:aqua),'window')
 box(x+2.12*s,1.82,z+2.82,.09,1.55,.09,cream)
 box(x+2.12*s,1.04,z+2.85,1.66,.12,.41,cream)
 box(x,h+.71,z+1.42*s,7.45,.29,3.69,coatColors[k%6]).rotation.x=s*.48
 }
 neighbourhood(x,z,k,h)
 box(x-2.15,h+1.21,z-.78,.72,1.7,.72,timber)
 }
 }
 houses.forEach(([x,z],i)=>{if(tile.x===0&&tile.z===0)cottage(x,z,i,[red,aqua,'#9e4860'][i],['#f0b25e','#eed39d','#d89565'][i])})
}
function inside(v){
 limits=[6.42,4.35,-4.32]
 const i=v.id-4
 box(0,-.23,0,14.44,.44,10.65,timber)
 for(let j=0;j<14;j++)for(let k=0;k<10;k++)box(j-6.5,.001,k-4.5,.996,.034,.996,(k+j)%2?'#c59d77':'#d3af85')
 box(0,2.35,-5,14.4,4.7,.29,v.color)
 for(const s of [-1,1]){
 box(7*s,1.15,0,.25,2.3,10,v.color)
 box(7*s,2.3,0,.35,.16,10,brass)
 windowFrame(4.65*s,2.83,-4.8,2.3,2)
 box(s*3.7,.45,4.98,6.25,.9,.22,timber)
 fixture(cyl(2.6*s,3.65,-4.48,.42,.52,gold,8,.46),'room')
 }
 box(0,.035,0,6.7,.04,6.5,v.color)
 for(const s of [-1,1])box(s*3.14,.063,0,.067,.015,6.2,cream)
 box(0,.062,-3.86,4.7,.1,1.7,navy)
 box(0,2.7,-4.78,4.1,2.61,.22,brass)
 box(0,2.7,-4.6,3.86,2.4,.15,i===0?cream:navy)
 if(i===10){
  for(let j=-2;j<=2;j++)box(j*.63,2.68,-4.45,.42,1.5-Math.abs(j)*.42,.12,'!#ffb36d')
 }else if(i===11){
  for(let j=-1;j<=1;j++){
   box(j*1.14,2.68,-4.44,1,1.5,.05,cream)
   for(let r=0;r<5;r++)box(j*1.14,3.17-r*.23,-4.4,.78,r?.06:.17,.04,r?navy:red)
  }
 }else if(i===12){
  for(let j=-2;j<=2;j++)for(let r of [2.19,3.23]){
   box(j*.72,r,-4.42,.65,.93,.17,v.color);box(j*.72,r+.17,-4.31,.31,.12,.07,brass)
  }
 }
 if(i===0){for(let k=0;k<3;k++)cyl(k-1,2.75,-4.45,.42,.11,[red,aqua,brass][k],10).rotation.x=pi/2}
 if(i===2)parked(0,-3.88,'#608098')
 if(i===3)for(let k=-2;k<=2;k++)pot(k*.84,-4.22,cream)
 if(i===5){cyl(0,2.7,-4.45,1.12,.21,cream,24).rotation.x=pi/2;beam([0,2.7,-4.25],[.62,3.29,-4.25],.09,navy);box(0,2.24,-4.26,.1,1,.08,red)}
 if(i===7)for(let k=0;k<23;k++)ball(rand()*3.6-1.8,rand()*2.1+1.64,-4.43,.047,.047,.04,gold)
 if([1,4,6,8,9].includes(i))for(let j=-4;j<=4;j++)box(j*.36,2.56,-4.45,.23,.27+1.6*rand(),.16,coatColors[(j+6)%6])
 block(0,-4.07,4.4,1.55)
 const host=citizen(i);host.position.set(0,.11,-2.68)
 if(hoursFor(v).open){
  for(const side of [-1,1]){
   const guest=citizen(i+5+(side===1?1:0))
   guest.position.set(5.8*side,.05,.03);guest.rotation.y=-side*1.35
   guest.userData.arms[0].rotation.x=-1.1
   if(v.id===14){
    cyl(side*4.86,.59,0,.12,1.18,navy);cyl(side*4.86,1.21,0,.65,.1,timber)
    disc(side*4.86,1.28,0,.35,.35,cream);ball(side*4.86,1.37,0,.23,.1,.22,red);block(side*4.86,0,1,1)
   }
  }
 }
 fixtures.forEach(([x,z],k)=>{
 block(x,z,2.3,1.39)
 local(x,0,z,()=>{
 box(0,.52,0,2.3,1.04,1.35,timber);box(0,1.1,0,2.4,.16,1.46,cream)
 box(0,.61,.69,2,.61,.05,v.color);box(0,.61,.745,.48,.08,.12,brass)
 switch(i){
 case 0:
 if(!k){box(0,1.64,0,1.26,.85,.79,navy);for(let a of [-1,1])cyl(a*.48,2.31,0,.44,.27,stone).rotation.x=pi/2}
 else{box(0,1.65,-.23,2,.96,.43,red);box(0,1.38,.2,1.93,.38,.79,red)}break
 case 1:
 for(let a=-4;a<=4;a++)box(a*.217,1.55+rand()*.14,0,.19,.68+rand()*.21,.66,coatColors[(a+5)%6]);break
 case 2:
 for(let a of [-1,1]){cyl(a*.51,1.72,0,.51,.46,choc).rotation.x=pi/2;cyl(a*.51,1.72,.24,.29,.05,stone).rotation.x=pi/2}break
 case 3:for(let a of [-1,1])pot(a*.55,0,k%2?red:aqua,1.18);break
 case 4:
 box(0,1.31,0,2,.28,1,navy)
 for(let a=-3;a<=3;a++)box(a*.24,1.5,rand()*.48-.19,.15,.11,.17,a%2?red:gold)
 cyl(0,1.94,-.36,.05,1.05,brass);ball(0,2.52,-.36,.18,.35,.18,choc);break
 case 5:
 box(0,1.89,0,1.41,1.5,.66,timber);cyl(0,2.04,.37,.54,.09,cream,16).rotation.x=pi/2
 box(0,2.21,.44,.055,.36,.035,navy);box(.15,2.04,.44,.33,.056,.035,navy);break
 case 6:
 for(let a of [-1,1]){box(a*.48,1.47,0,.87,.62,.85,stone);box(a*.48,1.47,0,.14,.65,.89,red)}break
 case 7:
 for(let a of [-1,1])beam([a*.55,1.15,0],[0,2.21,0],.08,navy)
 cyl(0,2.34,0,.33,1.81,brass,12,.59).rotation.z=1.12;break
 case 8:
 box(0,1.68,0,1.63,.87,.78,navy);cyl(0,1.68,.48,.33,.32,stone).rotation.x=pi/2;box(.43,2.23,0,.43,.28,.26,gold);break
 case 10:
 if(k===1){cyl(0,1.78,0,.43,1.16,stone);cyl(0,2.39,0,.48,.1,navy);box(0,1.62,.46,.11,.12,.31,brass)}
 else if(k===2){box(0,1.93,0,2,.11,.12,brass);for(let j=-1;j<=1;j++)box(j*.54,1.68,.08,.43,.56,.05,cream)}
 else{box(0,1.22,0,2.1,.09,1.15,navy);for(let s of [-1,1]){cyl(s*.5,1.37,0,.44,.21,k?choc:red,16);cyl(s*.5,1.5,0,.45,.08,gold,16)}}break
 case 11:
 box(0,1.24,0,1.96,.12,1.14,navy)
 for(let s of [-1,1])box(s*.89,1.62,0,.13,.84,.86,v.color)
 box(0,1.36,.21,1.34,.07,.94,cream)
 cyl(0,1.69,-.15,.28,1.72,k%2?red:choc,12).rotation.z=pi/2
 cyl(1,1.69,-.15,.38,.11,brass,12).rotation.z=pi/2;break
 case 12:
 for(let s of [-1,1]){
  box(s*.52,1.58,0,.97,.79,.65,k%2?navy:choc)
  box(s*.52,2,0,.4,.13,.11,brass)
  for(let a of [-1,1])box(s*.52+a*.3,1.58,0,.07,.81,.69,gold)
 }break
 case 9:
 box(0,2,-.22,1.8,1.8,.7,v.color);fixture(box(0,2.11,.16,1.46,1.09,.1,'!#54b7c7'),'window')
 ball(.42,1.62,.51,.16,.16,.16,red);box(-.32,1.53,.46,.49,.13,.22,brass)
 }
 })
 })
}
export function repair(){
 damage=0
 if(rides[1].obj)rides[1].obj.userData.damaged=false
 if(rides[1].obj)rides[1].obj.traverse(o=>{if(o.name==='windshield'){o.visible=true;o.scale.y=.01;rides[1].glass=o}})
}
function venueSigns(v){
 if(v.id===6)marker(2.65,-2,2.2,'Showroom',()=>handle('career','Garage'),'object')
 if(v.id===14)marker(2.65,-2,2.2,'Counter · 24h',()=>handle('career','Quay'),'object')
 marker(0,-1.66,2.75,'Talk · '+v.host,()=>handle('host',v),'chat')
 fixtures.forEach(([x,z],k)=>marker(x,z+1.39,2.85,v.stations[k],()=>handle('shelf',{v,k}),'object'))
}
function shop(v){
 const {x,z,color}=v
 box(x,2.35,z,7,4.7,5.41,color)
 box(x,4.7,z,7.42,.36,5.95,cream)
 box(x,4.96,z,6.91,.19,5.4,navy)
 box(x,1.32,z+2.78,1.65,2.64,.18,navy)
 box(x,1.54,z+2.91,1.31,1.75,.09,aqua)
 for(const s of [-1,1]){
 windowFrame(x+s*2.21,1.6,z+2.79,1.42,1.64)
 pot(x+s*1.53,z+3.52)
 }
 for(let j=-7;j<=7;j++)box(x+j*.45,3.23,z+3.19,.452,.21,1.32,j%2?color:cream).rotation.x=.22
 box(x,4.01,z+2.82,3.62,.78,.22,navy)
 for(let j=-2;j<=2;j++)cyl(x+j*.65,4.04,z+2.97,.18,.08,night?gold:brass,5).rotation.x=pi/2
 if(v.id%2===0)for(let i=-2;i<=2;i++){
  box(x+i*1.12,5.17,z+1.5,1.09,.34,.76,timber)
  ball(x+i*1.12,5.51,z+1.5,.56,.45,.37,i%2?pine:leaf)
 }
 if(v.id===11)ball(x,5,z,2.1,2.1,2.1,'#7594a1',1)
 if(v.id===8){cyl(x,6.7,z,.07,3.72,navy);ball(x,8.6,z,.16,.16,.16,'!#ff6348')}
}

function myHouse(){
 room(0)
 if(equipment.wall==='dusk'||equipment.wall==='fern'){
  const c=equipment.wall==='dusk'?'#7d4b54':'#326258'
  for(let j=-6;j<=6;j++){box(j,3.04,-4.985,.989,3.32,.042,c);box(j+.45,3.04,-4.947,.035,3.29,.035,brass)}
 }
 if(equipment.cover==='quilt'){
  box(0,1.35,-2.91,3.93,.15,1.95,pine)
  for(let j=-3;j<=3;j++)box(.52*j,1.43,-2.92,.34,.03,.34,cream).rotation.y=.785
 }
 if(equipment.display==='tank'){
  box(4.46,1.84,-3.62,2.16,1.05,.75,navy);fixture(box(4.46,1.86,-3.21,2.04,.95,.1,'!#468d95'),'window')
  for(let i=0;i<3;i++){
   ball(3.89+i*.55,1.7+i%2*.32,-3.12,.21,.115,.05,i===1?gold:cream)
   ball(3.66+i*.55,1.7+i%2*.32,-3.12,.09,.12,.05,brass)
  }
 }
 box(-4.6,1.62,-3.46,2.7,.34,1.38,cream);disc(-4.6,1.81,-3.42,.73,.43,aqua)
 cyl(-4.02,2,-3.69,.07,.43,brass)
 box(-4.6,2.92,-4.45,2.32,1.83,.16,'#9bd6dd')
 box(-5.55,1.99,-3.32,.08,.55,.1,red);box(-5.55,2.25,-3.3,.14,.23,.12,cream)
 box(-3.04,1.55,-3.66,.11,3.1,2.52,'#79b4b2')
 box(-5.51,1.42,1.58,2.53,.31,1.46,cream);box(-5.51,1.59,1.58,2.03,.09,1.06,'#8ed7dc')
 for(const s of [-1,1])box(s*2.4,1.42,-4.36,.54,2.83,.46,timber)
}
function bodyFor(r){return vehicleBody(r.x,r.z,r.angle==null?0:r.angle-pi/2,r===rides[2])}
function nearbyVehicles(x,z,exclude=null){
 return [...traffic,...availableRides()].filter(v=>v!==rides[ride]&&v!==exclude&&Math.abs(v.x-x)<7&&Math.abs(v.z-z)<7).map(bodyFor)
}
function vehicleClear(x,z,r=.32){return nearbyVehicles(x,z).every(b=>outsideVehicle(x,z,b,r))}
function stand(x,z,actorOccupancy=false,margin=null){
 const col=Math.round(x/32),row=Math.round(z/24),X=x-col*32,Z=z-row*24
 if(Math.abs(x)>206||Math.abs(z)>130)return false
 const b=margin??(isCar(ride)?1.23:ride?.65:.32),k=(col+6)*11+row+5
 if(k%4===1&&col*32< -50&&Math.abs(Math.abs(X)-5)<1.35+b&&Math.abs(Z-8.7)<.56+b)return false
 if(col>=3&&k%3===1&&Math.abs(Math.abs(X)-6)<.35+b&&Math.abs(Z-7.9)<.35+b)return false
 if(Math.abs(x-2)<.88+b&&Math.abs(z-21.62)<.42+b)return false
 if(Math.abs(x-64)<2.15+b&&z>31.66-b&&z<33.75+b)return false
 if(Math.abs(X)<13&&Z<0&&Z>-12){
 if(!col&&!row&&houses.some(([a,c])=>Math.abs(x-a)<3.39+b&&Math.abs(z-c)<2.57+b))return false
 if(water.has(k))return (X/10)**2+((Z+6)/5)**2>1&&!(Math.abs(Math.abs(X)-11)<.7&&Math.abs(Z+6)<1)
 const s=Math.round(X/9),t=!venues.some(v=>v.x===col*32+s*9&&v.z===row*24-6)&&(col||row!==1)&&(k+s)%4===0
 if((col||row)&&Math.abs(X-s*9)<3.42+b&&Math.abs(Z+6)<(t?3.68:2.7)+b)return false
 }
 if(Math.abs(Math.abs(X)-12)<.14+b&&Math.abs(Z+.6)<.14+b)return false
 if(Math.abs(Math.abs(X)-10)<.25+b&&Math.abs(Z-10)<.25+b)return false
 if(Math.abs(X-4)<1.25+b&&Math.abs(Z-8.3)<.35+b)return false
 if(k%3===0&&!outsideVehicle(X,Z,vehicleBody(8,5.15,0),b))return false
 if(actorOccupancy&&!vehicleClear(x,z,b))return false
 return true
}
function drivingClear(x,z,heading){
 const shape=vehicleBody(x,z,heading-pi/2,ride===2)
 return nearbyVehicles(x,z).every(b=>!vehiclesOverlap(shape,b))
  &&(!shared()||partner?.[0]!==-1||partner[4]||outsideVehicle(partner[1],partner[2],shape,.32))
  &&vehicleTerrainClear(shape,(a,c)=>stand(a,c,false,.26))
}
const water=new Set(parks.map(p=>p.k))
function resetStage(){
 murderGeometry=null
 chunks.clear()
 if(stage){stage.traverse(o=>{if(o.isInstancedMesh)o.dispose();if(o.userData.packed)o.geometry.dispose()});scene.remove(stage)}
 maker=stage=new T.Group();scene.add(stage);solids=[];seed=1021
}
function refreshTown(){
 resetStage();town();batch();dirty=true
}
function markerFor(obj,y,title,fn,cls){
 marker(obj.x,obj.z,y,title,fn,cls)
 const m=markers.at(-1);m.ref=obj
 m.node.onclick=()=>{if(ride)return;freeze=obj
 if(obj.label){if(vehiclePending||shared()&&obj.owner!==null){handle('blockedVehicle',null);return}const target=mountTarget(obj);if(target)go(...target,fn);else handle('blockedVehicle',null)}
 else go(obj.x,obj.z,fn)}
}
// Reuse the town's meshes and actor group. Reposition the four crew models
// only when their shift changes, never rebuild a streamed city block.
let incidentRoot=null,runner=null,escapeCar=null
function incident(value){
 const stop=value?.stops.find(r=>r.page==='Dispatch')
 blackout=value?.incident===0?stop:null
 incidentRoot?.removeFromParent();incidentRoot=runner=escapeCar=null
 if(!stop)return
 const old=maker;maker=dynamic
 incidentRoot=local(stop.x,0,stop.z,()=>{
  const k=value.incident
  if(k===0){
   box(0,.81,0,1.04,1.56,.54,navy)
   for(const sign of [-1,1])box(.21*sign,1,.31,.22,.45,.1,sign===1?red:lime)
  }else if(k===1)pet(false)
  else if(k===8){
   const man=citizen(4);man.rotation.y=pi
   beam([.41,.94,-.27],[1.5,2.53,-.8],.042,timber)
   box(.78,.27,0,.5,.55,.48,stone)
  }else if(k===6||k===7||k===9)runner=citizen(k)
  else if(k===2){citizen(1);const second=citizen(3);second.position.x=1.32}
  else{box(0,.28,0,1.05,.54,.69,timber);box(0,.58,0,.55,.05,.42,cream)}
  for(let i=1;i<=9;i++){
   if(k===2||k===9)for(const sign of [-1,1])box(i*.6,.075,.56*sign,.51,.014,.13,'#483837')
   else disc(i*.44,.074,(i%2?-.13:.13),.15,.09,'#563d32')
  }
  if(k===6||k===9)escapeCar=parked(0,0,'#72583a')
 })
 maker=old
}
function animateIncident(t){
 if(!incidentRoot)return
 const {x,z}=incidentRoot.position
 incidentRoot.visible=dist(x,z)<26
 if(!incidentRoot.visible)return
 const phase=(t+clockSkew)%20000
 if(runner){
  const running=duty.incident===6&&phase<3300
  runner.position.z=running?6*(1-phase/3300):0
  runner.rotation.y=running?pi:Math.atan2(actor.body.position.x-x,actor.body.position.z-z)
  runner.userData.legs.forEach((l,i)=>{l.rotation.x=running?(i?1:-1)*Math.sin(t*.017)*.75:0})
  runner.userData.arms[0].rotation.z=-2+.35*Math.sin(t*.008)
 }
 if(escapeCar){
  escapeCar.visible=phase<5000
  escapeCar.position.x=phase*.0065-12
  escapeCar.position.z=Math.round((z-3)/24)*24+3-z
 }
}
let duty=null,clockSkew=0,dutyNodes=[],chaseCar,homeSet,homePet
function dutySigns(){
 if(!duty)return
 if(area===3&&duty.home){marker(1.8,.7,1.7,'Office',()=>handle('night','Home'),'object');return}
 if(area!==-1)return
 for(const r of duty.stops){
  if(nearBy(r.x,r.z))marker(r.x,r.z,r.actor===undefined?1.6:2.65,r.label,()=>handle('night',r.page),'night-stop')
 }
}
export function watchScene(value,skew){
 const prior=duty;duty=value;clockSkew=skew
 if(prior?.incident!==value?.incident)incident(value)
 if(!duty)return
 const old=maker;maker=actors
 if(prior?.key!==duty.key){
  for(const o of dutyNodes)o.visible=false
  for(const r of duty.stops)if(r.actor!==undefined){
   const o=dutyNodes[r.actor]??=citizen(r.actor+1)
   o.position.set(r.x,0,r.z);o.rotation.y=.35
  }
  signs()
 }
 if(duty.tail&&!chaseCar)chaseCar=parked(0,0,'#f3bd2c')
 if(duty.home){
  if(!homeSet){
   homeSet=[
    local(0,.06,1,()=>{box(0,0,0,4.6,.027,2.2,pine);box(0,.02,0,4.3,.02,1.98,stone);box(0,.04,0,3.9,.012,1.6,red)}),
    local(6,0,-.4,()=>{cyl(0,.09,0,.42,.14,brass);cyl(0,1.16,0,.05,2.3,brass);cyl(0,2.24,0,.62,.8,gold,10,.55)}),
    local(5.8,0,3.75,()=>{cyl(0,.38,0,.5,.75,red,8,1.2);for(let j=-1;j<2;j++)ball(j*.32,1.2,0,.39,.64,.38,j?leaf:lime)}),
    local(0,0,-4.3,()=>{box(0,3,0,3,.13,.52,timber);for(let j=-1;j<2;j++){cyl(j,3.16,0,.23,.18,brass);cyl(j,3.51,0,.14,.6,brass,9,2.1)}})
   ]
  }
  if(duty.animal&&!homePet)homePet=pet(duty.animal==='Cat')
 }
 maker=old;tickWatch(0);dirty=true
}
function tickWatch(t){
 if(!duty)return
 for(const r of duty.stops)if(r.actor!==undefined){
  const o=dutyNodes[r.actor];o.visible=area===-1&&dist(r.x,r.z)<23
  if(o.visible)o.rotation.y=Math.atan2(actor.body.position.x-r.x,actor.body.position.z-r.z)
 }
 if(homeSet)homeSet.forEach((o,i)=>o.visible=area===3&&duty.wear.includes(i))
 if(homePet){
  homePet.visible=area===3&&!!duty.animal
  if(homePet.visible){
   homePet.position.set(1.8+.18*Math.sin(t*.002),.09,.7)
   homePet.rotation.y=Math.atan2(actor.body.position.x-1.8,actor.body.position.z-.7)
   if(!paused())dirty=true
  }
 }
 if(chaseCar){
  chaseCar.visible=false
  if(duty.tail&&area===-1){
   const car=watchTarget(duty.tail,Date.now()+clockSkew)
   chaseCar.position.set(car.x,0,car.z);chaseCar.visible=dist(car.x,car.z)<28
   for(const w of chaseCar.userData.wheels)w.rotation.z=-car.x/.431
   dirty=true
  }
 }
}

export function hoursFor(v){
 const [from,to]=v.id===14?[0,24]:[4,8,13].includes(v.id)?[12,24]:v.id===11?[17,24]:[7,19]
 const open=hour>=from&&hour<to
 return {open,label:from===0?'24 hours':(open?'Open ':'After hours ')+String(from).padStart(2,'0')+'–'+to}
}
export function toggleTorch(){
 torch=!torch;dirty=true;handle('feedback',torch?'Flashlight on':'Flashlight off')
}
export function townTime(){return {hour,wet:weatherNow()===1,mist:weatherNow()===2}}
function weatherNow(){return duty?.weather||((hour>=5&&hour<7)?2:(hour>=15&&hour<17||hour>=21&&hour<22)?1:0)}
export function waitUntil(dayHour){
 if(ride||shared())return false
 hour=dayHour;day(0);if(area===-1)refreshTown();signs();dirty=true;return true
}
function groundSound(x,z){
 if(area>=0)return area>=4?'tile':'wood'
 const dx=Math.abs(x-32*Math.round(x/32)),dz=Math.abs(z-3-24*Math.round((z-3)/24))
 if(dz<3.25||dx>12.8)return weatherNow()===1?'wet':'stone'
 if(dz<4.5)return 'stone'
 return 'grass'
}
function townSigns(){
 for(const t of [{x:64,z:30.65,label:'Street kitchen'},{x:0,z:22.8,label:'Corner kiosk'}]){
  if(!nearBy(t.x,t.z))continue
  marker(t.x+2,t.z,1.52,t.label,()=>handle('coffee',t.label),'object')
  markers.at(-1).quiet=true
 }
 for(const t of streets)if(!(t.k%2)&&nearBy(t.x,t.z)){
  const x=t.x+4,z=t.z+8.3
  marker(x,z-.86,1.65,'Sit',()=>posture('sit',{x,z}),'object')
  markers.at(-1).quiet=true
 }
 if(parcelStop&&nearBy(parcelStop.x,parcelStop.z))marker(parcelStop.x+1.7,parcelStop.z,2.3,'Deliver order',()=>handle('career','Quay'),'object')
 if(nearBy(64,30.65))marker(64,30.65,2.7,'Quay Market',()=>handle('career','Market'),'door')
 for(const p of parks)if(nearBy(p.x,p.z))marker(p.x,p.z+5.84,1.85,'Fish · Pier',()=>handle('career','Fish'),'object')
 for(const v of venues)if(nearBy(v.x,v.z))marker(v.x,v.z+4.16,2.6,v.name+(hoursFor(v).open?'':' · ☾'),()=>enter(v.id),'door')

 marker(0,21.65,2.1,'Home',()=>enter(3),'door')
 for(const v of availableRides())markerFor(v,isCar(v.id)?2.34:2.02,v.label,()=>mount(v.id),'vehicle')
 for(const r of [...locals,...pets])if(nearBy(r.base,r.z)){
 const person=r.kind==='person'
 markerFor(r,person?2.95:1.62,(person?'Talk · ':'Pet · ')+r.name,()=>{freeze=r;handle(person?'talk':'pet',r)},'chat')
 }
}
function mountTarget(r){
 const p=actor.body.position,b=bodyFor(r)
 const target=closestVehicleSide(b,p.x,p.z)
 if(stand(...target,true))return target
 return safeVehicleExit(b,p.x,p.z,(x,z)=>stand(x,z,true))
}
// The streets are built on a 32 x 24 grid. Sample underneath each axle.
function tyreSurface(x,z){
 const dx=Math.abs(x-32*Math.round(x/32)),dz=Math.abs(z-3-24*Math.round((z-3)/24))
 if(dx<=12.8&&Math.abs(dz-3.8)<.615)return .0525
 return (dx>=12.8||dz<=3.2) ? .013 : -.01
}
const axle=.88*bikeScale, saddleLift=.45+(bikeScale-1)*1.04
function groundBike(o,r,dt){
 const dx=Math.sin(r.angle),dz=Math.cos(r.angle),m=o.userData
 const front=tyreSurface(r.x+axle*dx,r.z+axle*dz),rear=tyreSurface(r.x-axle*dx,r.z-axle*dz)
 const travel=(r.x-(m.x??r.x))*dx+(r.z-(m.z??r.z))*dz
 const turn=r.angle-(m.angle??r.angle)
 const rate=Math.atan2(Math.sin(turn),Math.cos(turn))/Math.max(.001,dt)
 m.angle=r.angle;m.x=r.x;m.z=r.z
 const speed=Math.min(14,Math.abs(travel)/Math.max(.001,dt))
 const target=Math.max(-.34,Math.min(.34,-rate*speed*.018))
 m.lean=(m.lean||0)+(target-(m.lean||0))*(1-Math.exp(-dt*9))
 const steer=Math.max(-.36,Math.min(.36,Math.atan2(2*axle*rate,Math.max(3,speed))))
 for(const pivot of m.steering)pivot.rotation.y+=(steer-pivot.rotation.y)*(1-Math.exp(-dt*11))
 if(Math.abs(travel)<7)for(const wheel of m.wheels)wheel.rotation.z-=travel/(.43*bikeScale)
 const pitch=Math.atan2(front-rear,2*axle)
 m.frame.rotation.set(m.lean,0,pitch,'ZXY')
 // Rotate around the tyre contact line, leaving both contact patches flat.
 m.frame.position.y=-.012+.075*Math.abs(Math.sin(m.lean))
 m.contacts[0].position.y=(rear-front)/(2*bikeScale)+.004
 m.contacts[1].position.y=(front-rear)/(2*bikeScale)+.004
 return (front+rear)/2
}
function seatRider(person,bike){
 const rig=person.rig,frame=bike?.userData?.frame
 person.head.visible=!bike;person.helmet.visible=!!bike
 person.shadow.visible=!bike
 if(!bike){for(const limb of person.limbs)limb.scale.y=1;rig.position.set(0,0,0);rig.rotation.set(0,0,0);return}
 const lean=frame?.rotation.x||0,pitch=frame?.rotation.z||0
 person.body.rotation.z=0
 rig.rotation.set(.24-pitch,0,lean,'ZXY')
 rig.position.set(-.55*bikeScale*Math.sin(lean),((bike.position.y||0)-.04-.29*pitch)/.83,-.40)
 person.limbs.forEach((part,i)=>{part.scale.y=i%2?1.32:1.1;part.rotation.x=i%2?-1.57:-1.27})
}

function ridePose(id){
 if(ride!==id){resetPose();turnSignal=0;reversing=false}
 if(ride!==id)fx(id===2?'bike':id?'start':ride===2?'stand':'park')
 seatRider(actor,id===2?rides[2].obj:null)
 if(ride!==id){
  endLook();raised=false;headingLag=NaN;boom=lift=orbit=steering=0;braking=false
 }
 ride=id
 cameraControls()
 headTurn=0;yaw=actor.body.rotation.y
 actor.limbs.forEach((limb,i)=>limb.rotation.x=ride===2?(i===0||i===2?-.74:-1.05):0)
 actor.body.visible=!isCar(ride);actor.body.scale.setScalar(ride===2?.83:1)
 actor.body.position.y=ride===2?saddleLift:0
}
function applyAuthoritativePosition(r){
 const position=r.position
 const owned=availableRides().find(v=>v.owner===r.seat)
 if(owned){
  if(area!==-1){ride=0;enter(-1)}
  stopMotion();ridePose(owned.id)
  actor.body.position.set(owned.x,owned.id===2?saddleLift:0,owned.z);actor.body.rotation.y=owned.angle
 }else{
  ridePose(0)
  if(Array.isArray(position)&&position.length>=4){
   if(area!==position[0])enter(position[0],true)
   actor.body.position.set(position[1],0,position[2]);actor.body.rotation.y=position[3];yaw=position[3]
  }
  stopMotion()
 }
 lastPos='';engine(ride?0:-1);signs();resize();dirty=true
}
function syncSharedVehicles(r,{fresh=false}={}){
 if(!Array.isArray(r.vehicles))return
 const heldBefore=ride, prior=rides.map(v=>v?.owner), receipt=r.movementReceipt
 const newReceipt=Number.isInteger(receipt?.seq)&&receipt.seq>lastMovementReceiptSeq
 const rejected=!!newReceipt&&receipt.accepted===false
 if(newReceipt)lastMovementReceiptSeq=receipt.seq
 for(const row of r.vehicles){
  const v=rides[row.id];if(!v)continue
  const wasOwner=v.owner
  v.owner=row.owner
  // Preserve only the current driver's collision-checked prediction.
  // All other clients render this same authoritative physical entity.
  if(fresh||v.id!==ride||row.owner!==r.seat||wasOwner!==r.seat||rejected){
   v.x=row.x;v.z=row.z;v.angle=row.angle
  }
 }
 const owned=availableRides().find(v=>v.owner===r.seat)?.id||0
 if(fresh||heldBefore!==owned||rejected){applyAuthoritativePosition(r)}
 else if(prior.some((owner,i)=>owner!==rides[i]?.owner))signs()
}
async function requestVehicle(i,point){
 const code=state.code,seat=state.seat,prior=ride,p=actor.body.position,id=i||prior
 if(vehiclePending||!sharedReady()||!rides[id])return
 const before=rides[id]
 if(i&&before.owner!==null||!i&&before.owner!==seat){handle('blockedVehicle',null);return}
 const q=n=>+n.toFixed(2),pos=[-1,q(i?p.x:point[0]),q(i?p.z:point[1]),q(actor.body.rotation.y),0]
 const props=i?{vehicle:id,pos}:{vehicle:id,pos,park:[q(p.x),q(p.z),q(actor.body.rotation.y)]}
 const request={code,seat,id,type:i?'vehicle-enter':'vehicle-exit'}
 vehiclePending=request;stopMotion();dirty=true
 try{
  const result=await send(request.type,props,true)
  if(state.code!==code||state.seat!==seat||vehiclePending!==request)return
  // A reply alone is not approval; the server must project this exact
  // owner's change and current seat position. On missing reply its next
  // sync may still reconcile an accepted reservation.
  const row=result?.type==='room'&&result.code===code&&result.seat===seat&&result.vehicles?.find(v=>v.id===id)
  const confirmed=row&&(i?row.owner===seat:row.owner===null)&&result.position?.[4]===(i?id:0)
  if(!confirmed&&result?.type==='room'&&(!i?ride===prior:ride!==i))handle('blockedVehicle',null)
 }catch{
  // An unavailable receipt never grants the local reservation; a later sync
  // can still restore the actual server outcome.
 }finally{
  if(vehiclePending===request){vehiclePending=null;lastPos='';dirty=true}
 }
}
let demo=null
export function testRide(model){
 if(ride||shared()||parcelStop||demo)return false
 const slot=outfitShop[model][1],id=slot==='car'?1:2
 if(!['car','bike'].includes(slot))return false
 const vehicle=rides[id],point=mountTarget(vehicle)
 if(!point||!travel(...point))return false
 const previous=equipment
 dress({...equipment,[slot]:model,trim:'brass'})
 mount(id)
 if(ride!==id){dress(previous);return false}
 demo={previous,damage}
 return true
}
function mount(i){
 if(area!==-1||vehiclePending)return
 const oldRide=ride,origin=actor.body.position.clone(),oldAngle=actor.body.rotation.y
 if(i){
  const p=actor.body.position,v=rides[i]
  if(!v||!availableRides().includes(v)||ride||shared()&&v.owner!==null||!canEnterVehicle(bodyFor(v),p.x,p.z,(a,c)=>stand(a,c,false,.30)&&nearbyVehicles(a,c,v).every(b=>outsideVehicle(a,c,b,.30)))){
   handle('blockedVehicle',null);return
  }
  if(shared()){void requestVehicle(i,null);return}
 }
 if(!i&&ride){
  const p=actor.body.position,old=ride,vehicle=rides[old]
  // Use the driver's actual final local collision-checked pose when finding
  // an exit. No reservation is released while waiting for server reply.
  vehicle.x=p.x;vehicle.z=p.z;vehicle.angle=actor.body.rotation.y
  const hull=bodyFor(vehicle)
  const point=safeVehicleExit(hull,p.x,p.z,(x,z)=>stand(x,z,false,.32)&&nearbyVehicles(x,z).every(b=>outsideVehicle(x,z,b,.32))&&(!shared()||partner?.[0]!==-1||partner[4]||Math.hypot(x-partner[1],z-partner[2])>=.64))
  if(!point){handle('blockedVehicle',null);return}
  if(shared()){void requestVehicle(0,point);return}
  p.set(point[0],0,point[1])
 }
 stopMotion();ridePose(i)
 if(ride){const r=rides[ride];actor.body.position.set(r.x,ride===2?saddleLift:0,r.z);actor.body.rotation.y=r.angle}
 if((i||oldRide)&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
  const diff=(i?origin.sub(actor.body.position):actor.body.position.clone().sub(origin)).applyAxisAngle(up,-(i?actor.body.rotation.y:oldAngle))
  transfer={time:performance.now(),enter:!!i,x:diff.x,z:diff.z,bike:(i||oldRide)===2}
 }
 if(!ride&&demo){const original=demo;demo=null;damage=original.damage;dress(original.previous)}
 engine(ride?0:-1);signs();resize()
}
function updateTown(dt,now){
 const p=actor.body.position
 if(Math.abs(centerX-p.x)>7||Math.abs(centerZ-p.z)>7){stream();signs()}
 decayImpact(dt)
 animateStreet(now,dt);animateIncident(now)
 el('location').textContent=district(p.x,p.z)
 if(ride){
 const r=rides[ride];r.x=p.x;r.z=p.z;r.angle=actor.body.rotation.y;actor.body.position.y=ride===2?saddleLift:0;engine(speedNow,ride===2)}
 for(const r of movingObjects){
 if(r.id&&r.label&&!availableRides().includes(r)){if(r.obj)r.obj.visible=false;continue}
 const d=dist(r.x,r.z)
 if(d>(canvas.dataset.gpu?26:18)){if(r.obj)r.obj.visible=false;continue}
 const human=r.kind==='person',animal=r.kind&&!human,rock=r.dx!==undefined,vehicle=r.label
 if(!r.obj){
 maker=dynamic
 if(rock)r.obj=ball(r.x,.19,r.z,.29,.25,.32,'#716965')
 else if(human)r.obj=citizen(r.k+(r.friend?3:0))
 else if(animal)r.obj=pet(r.kind==='cat')
 else if(r===rides[2])r.obj=bike()
 else if(r===rides[1])r.obj=parked(0,0,paintFor(equipment.car),true,equipment.car)
 else r.obj=parked(0,0,vehicle?(r.id===3?aqua:red):coatColors[r.k%6],!!vehicle)
 }
 const o=r.obj;o.visible=true
 if(rock){
 const reach=isCar(ride)?1.38:ride?.89:.6
 if(d<reach&&d>.001){if(Math.hypot(r.dx,r.dz)<.5)fx('rock');r.dx=(r.x-p.x)/d*(ride?5:2);r.dz=(r.z-p.z)/d*(ride?5:2)}
 if(Math.abs(r.dx)+Math.abs(r.dz)>.025){
 if(stand(r.x+r.dx*dt,r.z+r.dz*dt)){r.x+=r.dx*dt;r.z+=r.dz*dt}
 r.dx*=Math.exp(-4*dt);r.dz*=Math.exp(-4*dt);o.rotation.x+=r.dz*dt*2;o.rotation.z-=r.dx*dt*2
 }
 o.position.set(r.x,.19,r.z);continue
 }
 let y=0
 if(human||animal){
 const phase=now*.00052+r.k,meet=human&&r.k%3!==0&&hour>=12&&hour<14
 const shift=(hour+(r.k%5)*.22)%24
 const route=shift<6||shift>=22?-8:shift<9?6:shift<12?8:shift<14?0:shift<17?7:shift<20?-5:-8
 if(human)r.routine=shift<6||shift>=22?'night shift':shift<9?'on the way to work':shift<12?'opening the shops':shift<14?'on a lunch break':shift<17?'running errands':shift<20?'buying supper':'walking home'
 const greeting=freeze===r||d<2.35
 const targetX=meet?(r.friend?r.base+1.3:r.base-1.3):human?r.base+(r.friend?-route:route)*.7+Math.sin(phase)*.65:r.base+Math.sin(phase*1.85)*1.4
 const delta=targetX-r.x,pace=greeting?0:Math.min(1,Math.abs(delta)*4)
 if(!greeting)r.x+=Math.sign(delta)*Math.min(Math.abs(delta),dt*(1.09+(r.k%5)*.225))
 const aim=greeting?Math.atan2(p.x-r.x,p.z-r.z):meet?(r.friend?1.57:-1.57):Math.sign(delta)*1.57
 o.rotation.y+=Math.atan2(Math.sin(aim-o.rotation.y),Math.cos(aim-o.rotation.y))*(1-Math.exp(-dt*9))
 const swing=Math.sin(now*(.0065+(r.k%5)*.0011)+r.k)
 y=.059*Math.abs(swing)*pace
 if(human){
 const {arms,legs}=o.userData
 for(let i=0;i<2;i++){
 legs[i].rotation.x=(i?1:-1)*swing*.51*pace
 arms[i].rotation.x=-legs[i].rotation.x
 }
 arms[1].rotation.z=greeting?2.05+.33*swing:meet?.68+.25*swing:.12
 if(meet&&pace<.2)arms[1].rotation.x=-.92+.26*swing
 }else{
 const tail=o.getObjectByName('tail');if(tail)tail.rotation.y=swing*(greeting?1.01:.37)
 if(greeting)y+=.088*Math.abs(swing)
 }
 }else if(vehicle)o.rotation.y=r.angle-pi/2
 else o.rotation.y=0
 if(o.userData.wheels){
 const driving=r===rides[ride]
 const velocity=vehicle?(driving?vx*Math.sin(r.angle)+vz*Math.cos(r.angle):0):r.pace??4.6
 if(driving)reversing=velocity<-.15
 if(o.userData.reverse)o.userData.reverse.visible=driving&&reversing
 if(o.userData.blink)for(let i=0;i<2;i++)o.userData.blink[i].visible=driving&&turnSignal===(i?1:-1)&&now%850<430
 if(o.userData.brake)o.userData.brake.visible=driving?braking:r.pace<.8
 if(r===rides[2])y=groundBike(o,r,dt)
 else for(const wheel of o.userData.wheels)wheel.rotation.z-=velocity*dt/.431
 if(isCar(r.id)){
 if(r.glass){r.glass.scale.y=Math.min(1,r.glass.scale.y+dt*1.45);if(r.glass.scale.y>=1)r.glass=null}
 for(const pivot of o.userData.steering||[])pivot.rotation.y=driving?steering*.44:0
 const front=tyreSurface(r.x+1.28*Math.sin(r.angle),r.z+1.28*Math.cos(r.angle))
 const rear=tyreSurface(r.x-1.28*Math.sin(r.angle),r.z-1.28*Math.cos(r.angle))
 const spring=(front+rear)*.5-.013+(driving?bump*.31:0)
 const step=Math.min(.04,dt)
 r.springV=((r.springV||0)+(spring-(r.spring||0))*182*step)*Math.exp(-step*13)
 r.spring=(r.spring||0)+r.springV*step;y=r.spring
 o.rotation.x+=((driving?steering*velocity*.003:0)-o.rotation.x)*(1-Math.exp(-dt*9))
 const pitch=(front-rear)*.39+(driving?bump*.32+(braking?-.048:0):0)
 o.rotation.z+=(pitch-o.rotation.z)*(1-Math.exp(-dt*14))
 if(!shared()&&r.id===1&&damage&&!o.userData.damaged){o.traverse(part=>{if(part.name==='windshield')part.visible=false});o.userData.damaged=true}
 }
 }
 o.position.set(r.x,y,r.z)
 if(r===rides[2]&&ride===2)seatRider(actor,o)
 }
 dirty=true
}
function daylight(){return T.MathUtils.smoothstep(hour,5.1,7.1)*(1-T.MathUtils.smoothstep(hour,17.4,19.65))}
function day(dt){
 const previous=Math.floor(hour),priorWeather=weatherNow()
 hour=(hour+dt/30)%24
 rest=Math.max(0,rest-dt*.025);hygiene=Math.max(0,hygiene-dt*.033)
 if(state&&area<0&&previous!==Math.floor(hour)){if(priorWeather!==weatherNow())refreshTown();signs()}
 const light=hour>=6&&hour<18.75
 const twilight=Math.max(0,1-Math.min(Math.abs(hour-6),Math.abs(hour-18.75))/1.6)
 if(night===light){night=!light;if(area<0)refreshTown()}
 const angle=(hour-6)*pi/12.75
 sun.position.set(focus.x+Math.cos(angle)*22,night?14:5+18*Math.max(0,Math.sin(angle)),focus.z+8)
 sun.target.position.copy(focus);sun.intensity=.45+1.75*daylight()
 sun.color.set('#fff0cd').lerp(sunset,twilight).lerp(moon,1-daylight())
 const tint=el('tint')
 tint.style.background=area<0&&twilight&&!night?'linear-gradient(180deg,rgba(237,102,38,'+twilight*.18+'),transparent 90%)':'transparent'

 if(area<0&&!night&&weatherNow()===1)tint.style.background='linear-gradient(#273d5b45,#293c521c)'
 const min=Math.floor(hour*60)
 el('clock').textContent=(night?'Night':hour<12?'Morning':hour<17?'Afternoon':'Evening')+' · '+String(Math.floor(min/60)).padStart(2,'0')+':'+String(min%60).padStart(2,'0')
 el('sun').style.left=(night?50:Math.max(4,Math.min(96,(hour-6)*7.8)))+'%'
 el('sun').style.bottom=(night?8:Math.max(1,Math.sin(angle)*16))+'px'
 el('sun').style.background=night?'#e5eafa':twilight>.25?'#ff8745':'#ffd773'
 el('energy').value=rest;el('wash').value=hygiene
}
export function life(act){
 const cue={'Sleep':'sleep','Brush teeth':'brush','Take a bath':'bath','Read':'paper'}[act]
 if(cue)fx(cue)
 if(act==='Sleep'){hour=7;rest=100}
 if(act==='Brush teeth')hygiene=Math.min(100,hygiene+35)
 if(act==='Take a bath')hygiene=100
 if(act==='Read')rest=Math.min(100,rest+10)
 if(act==='Radio')tune()
 day(0);dirty=true
}
export function mapData(){
 const murder=isMurderCase(),mappedHouses=murder?[0,1,2].map(a=>{const p=murderCityAnchor(a,venues);return [p.x,p.z-4.16]}):houses
 const caseLocationAnchors=murder?state.story.locations.map(l=>({...murderCityAnchor(l.area,venues),area:l.area,id:l.id,title:l.title})).filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.z)):[]
 return {demo:!!demo,lots,parks,streets,rides:[null,...availableRides()],p:actor.body.position,area,houses:mappedHouses,home,names:names[state.id],partner,facing:actor.body.rotation.y,ride,damage,caseLocationAnchors}
}
let parcelStop=null,onTrip=null
export function courier(stop,callback){parcelStop=stop;onTrip=callback;if(state)signs()}
export function travel(x,z,restore=false){
 if(shared()&&(ride||vehiclePending)){handle('parkFirst',null);return false}
 if(ride){mount(0);if(ride)return false}
 const target=validTravelDestination(x,z,(a,c)=>stand(a,c,true))
 if(!target){handle('travelBlocked',null);return false}
 if(!restore&&parcelStop)onTrip?.()
 resetPose()
 if(area>=0){area=-1;dynamic.visible=true;zoom=1;resize()}
 actor.body.position.set(target[0],0,target[1]);goal=null;path=[];auto=null;freeze='';refreshTown();signs();follow(1)
 return true
}

export const place=(id:number,k:number)=>{
 if(id===MURDER_CASE_ID&&isMurderCase()){
  const a=Math.floor(k/4),loc=state.story.locations.find(l=>l.area===a),r=state.story.resources.find(r=>r.location===loc?.id&&r.marker===k%4)
  return (loc?.title||murderRoomName(a)||'Case location')+' · '+(r?.title||'Inspect object')
 }
 return (names[id][Math.floor(k/4)]||'Home')+' · '+objectNames[k%4]
}
function marker(x,z,y,label,action,kind,done=false){
 const node=document.createElement('button')
 node.className='mark '+kind+(done?' done':'');node.textContent=label
 node.onclick=()=>go(x,z,action)
 el('markers').append(node);markers.push({x,z,y,label,action,node})
}
function useMurderAnchor(expectedArea,anchor,action){
 if(!isMurderCase()||area!==expectedArea||ride||paused())return
 const ready=()=>murderCanUseAnchor(area,expectedArea,actor.body.position,anchor,free,!!ride)
 if(ready()){path=[];goal=null;auto=null;action();return}
 // Legacy route search may stop near a blocked point. Re-check exact anchor
 // and full short segment afterwards; never examine remotely or through a wall.
 go(anchor.x,anchor.z,()=>{if(ready())action()})
}
function murderMarker(anchor,visual,label,action,kind,done=false,pickBox=null){
 const expected=area,invoke=()=>useMurderAnchor(expected,anchor,action)
 marker(anchor.x,anchor.z,visual.y,label,invoke,kind,done)
 const m=markers.at(-1);m.visual=visual;m.pickBox=pickBox;m.murderExpected=expected;m.node.onclick=invoke
}
function murderSigns(){
 for(const m of eligibleMurderMarkers(state.story,area,state.seat,state.solo)){
  const box=m.witness?murderGeometry?.personBoxes.get(m.person):murderGeometry?.propBoxes.get(m.recordId)
  if(!box)continue
  const c=box.getCenter(new T.Vector3()),y=box.max.y+(m.witness?.38:.78),label=m.witness?'Talk · '+m.resource.title:m.resource.collected?'Review source':'Examine '+m.shape
  const payload={recordId:m.recordId,area,...(m.witness?{person:m.person}:{marker:m.marker})}
  murderMarker(m.anchor,{x:c.x,y,z:c.z},label,()=>handle('murder-examine',payload),m.witness?'chat':'object',!!m.resource.collected,box)
  markers.at(-1).quiet=!m.witness
 }
 const child=murderParentChild(area)
 if(child!==null)murderMarker(childDoorAnchor,{x:6.65,z:childDoorAnchor.z,y:2.57},state.story.locations.find(l=>l.area===child)?.title||'Side room',()=>enter(child),'door')
 const parent=murderChildParent(area),exit={x:0,z:4.03}
 murderMarker(exit,{...exit,y:1.35},parent===null?'Outside':'Return to '+(venues[parent-4]?.name||'venue'),()=>enter(parent??-1),'exit')
}
let drawer=null,photo=null
function openDrawer(id,item){
 if(drawer)return
 const [x,z]=fixtures[id%4],old=maker
 maker=actors
 const mesh=local(x,.87,z+.68,()=>{
  box(0,0,0,2.05,.44,.13,timber);ball(0,0,.13,.09,.09,.09,brass)
  box(0,-.2,-.34,2.02,.07,.66,choc);box(.12,-.14,-.31,.84,.035,.43,cream)
  for(const side of [-1,1])box(side*.97,0,-.33,.09,.39,.64,timber)
 })
 maker=old;drawer={id,item,mesh,z:z+.68,start:performance.now(),serial:areaSerial}
}
export function takePhoto(callback){photo=callback;dirty=true}
function signs(){
 el('markers').replaceChildren();markers=[];near=null;dutySigns()
 const id=state?.id??0
 const spots=state?.pages.at(-1).spots||[]
 if(area===-1){
 townSigns()
 if(!isMurderCase())houses.forEach(([x,z],i)=>{
 const list=spots.filter(s=>Math.floor(s.id/4)===i),count=list.filter(s=>!s.found).length
 marker(x,z+3.59,2.05,names[id][i]+(list.length?'  '+(count?'◆ '+count:'✓'):''),()=>enter(i),'door',list.length&&!count)
 })
 }else{
 if(isMurderCase()&&murderHasScene(area)){murderSigns();dirty=true;return}
 if(area>=4)venueSigns(venues[area-4])
 else if(area===3){
 const actions=['Brush teeth','Radio','Take a bath','Read']
 fixtures.forEach(([x,z],k)=>marker(x,z+1.39,2.86,actions[k],()=>handle('routine',actions[k]),'object'))
 marker(-2.6,.75,1.95,'Furnish apartment',()=>handle('career','Home'),'object')
 marker(0,-1.37,1.9,'Sleep',()=>handle('routine','Sleep'),'object')
 }else fixtures.forEach(([x,z],k)=>{
 let item=spots.find(s=>s.id===area*4+k)
 marker(x,z+1.39,2.86,(item?(item.found?'✓ ':'◆ '):'')+objectNames[k],()=>openDrawer(area*4+k,item),'object',item?.found)
 })
 marker(0,4,1.16,'Outside',()=>enter(-1),'exit')
 }
 dirty=true
}
function batch(){
 if(stage.userData.town)return
 collectFixtures(stage,area>=0)
 if(canvas.dataset.gpu){
  const batches=new Map()
  stage.updateMatrixWorld(true)
  stage.traverse(o=>{
   if(!o.isMesh)return
   const k=o.geometry.id+'-'+o.material.id+'-'+o.castShadow
   if(!batches.has(k))batches.set(k,[])
   batches.get(k).push(o)
  })
  stage.clear()
  for(const list of batches.values()){
   const m=list[0],group=new T.InstancedMesh(m.geometry,m.material,list.length)
   list.forEach((obj,i)=>group.setMatrixAt(i,obj.matrixWorld))
   group.castShadow=m.castShadow;group.receiveShadow=true;stage.add(group)
  }
 }
}
function enter(n,resuming=false){
 if(ride)return
 resetPose()
 const murder=isMurderCase(),old=area,parent=murder?murderChildParent(n):null
 // The case's side rooms are actual adjoining interiors, not disguised
 // generic houses. Resume can restore a saved child scene on relaunch.
 if(parent!==null&&old!==parent&&!resuming)return
 if(murder&&n===-1&&murderChildParent(old)!==null&&!resuming)n=murderChildParent(old)
 if(old!==n)fx('door');area=n
 dynamic.visible=!!state&&n<0
 freeze='';resetStage()
 actor.body.position.set(0,0,n<0?3.15:3.01)
 if(n<0&&old>=0){const anchor=murder&&murderHasScene(old)?murderCityAnchor(old,venues):null;const [x,z]=old>=4?[venues[old-4].x,venues[old-4].z]:old===3?home:houses[old];actor.body.position.set(anchor?.x??x,0,anchor?.z??(z+4.15))}
 doorGlow=n<0&&old>=0&&!resuming?{x:actor.body.position.x,z:actor.body.position.z-.55,until:performance.now()+2300}:null
 if(n<0){if(state)town();else outside(0)}
 else if(murder&&murderHasScene(n)){
  const built=buildMurderScene(n,{box,cyl,ball,beam,local,block,windowFrame,citizen});limits=built.limits
  stage.updateMatrixWorld(true)
  murderGeometry={propBoxes:new Map(built.propNodes.map(p=>[p.recordId,new T.Box3().setFromObject(p.node,true)])),personBoxes:new Map(built.personNodes.map(p=>[p.person,new T.Box3().setFromObject(p.node,true)]))}
  if(murderChildParent(old)===n)actor.body.position.set(childDoorAnchor.x-.21,0,childDoorAnchor.z)
 }else if(n>=4)inside(venues[n-4])
 else if(n===3)myHouse()
 else room(n)
 batch()
 actor.body.rotation.y=murder&&murderChildParent(old)===n?-pi/2:area<0?.18:pi
 yaw=actor.body.rotation.y;headTurn=0;pitch=-.13
 goal=null;path=[];auto=null;keys.clear();stick=[0,0]
 el('location').textContent=n<0?'Lantern Quay':n>=4?venues[n-4].name:n===3?'Home':murder?murderRoomName(n):names[state?.id??0][n]
 signs();areaSerial++;resize();follow(1);dirty=true
}
function free(x,z){
 if(state&&area===-1)return stand(x,z,true)
 return Math.abs(x)<limits[0]&&z<limits[1]&&z>limits[2]&&!solids.some(([a,b,c,d])=>Math.abs(a-x)<c&&Math.abs(b-z)<d)
}
function go(x,z,action=null){
 if(!state||paused()||ride||vehiclePending)return
 if(restPose)resetPose()
 const p=actor.body.position,round=a=>Math.round(a*4)/4
 const start={x:round(p.x),z:round(p.z),prev:null},q=[start],seen=new Set()
 let best=start,cost=Infinity
 for(let i=0;i<q.length&&i<32000;i++){
 const v=q[i],d=Math.hypot(x-v.x,z-v.z)
 if(d<cost){best=v;cost=d}
 if(cost<(area<0?.36:.19))break
 for(let [a,b] of [[1,0],[-1,0],[0,-1],[0,1],[1,1],[1,-1],[-1,1],[-1,-1]]){
 const X=v.x+a/(area<0?2:4),Z=v.z+b/(area<0?2:4),k=X*10000+Z
 if(!seen.has(k)&&free(X,Z)&&(!(a*b)||free(X,v.z)&&free(v.x,Z))){seen.add(k);q.push({x:X,z:Z,prev:v})}
 }}
 path=[];while(best.prev){path.unshift(best);best=best.prev}
 auto=cost<1.72?action:null;goal=path.shift();if(!goal&&auto){auto=null;action()}
}
function paused(){return !!document.querySelector('dialog[open]')}
function interact(){if(vehiclePending)return;if(ride){mount(0);return}if(near&&!paused()){path=[];goal=null;auto=null;near.action()}}
let stick=[0,0]
const joy=el('joy')
let stickOwner=null
const handheld=()=>innerWidth<=730||(innerHeight<=550&&innerWidth<=1000)||window.matchMedia?.('(pointer:coarse)')?.matches&&innerWidth<1100
function joystick(e){
 const r=joy.getBoundingClientRect(),dx=e.clientX-r.x-r.width/2,dy=e.clientY-r.y-r.height/2,m=Math.max(32,Math.hypot(dx,dy))
 const pressure=Math.min(1,Math.max(0,(Math.hypot(dx,dy)-5)/29));stick=[dx/Math.max(1,Math.hypot(dx,dy))*pressure,dy/Math.max(1,Math.hypot(dx,dy))*pressure];joy.firstElementChild.style.transform='translate('+stick[0]*29+'px,'+stick[1]*29+'px)'
}
joy.onpointerdown=e=>{if(paused()||stickOwner!==null)return;e.preventDefault();goal=null;auto=null;path=[];stickOwner=e.pointerId;joy.setPointerCapture(e.pointerId);joystick(e)}
joy.onpointermove=e=>{if(stickOwner===e.pointerId&&joy.hasPointerCapture(e.pointerId))joystick(e)}
const releaseStick=()=>{stickOwner=null;stick=[0,0];joy.firstElementChild.style.transform=''}
joy.onpointerup=joy.onlostpointercapture=joy.onpointercancel=e=>{if(stickOwner===e.pointerId)releaseStick()}
el('act').onclick=interact
window.addEventListener('keydown',e=>{
 if(paused()||!state||vehiclePending||e.target.matches('input,textarea,select')||e.target.closest?.('#room-chat-drawer,[contenteditable=true]'))return
 const k=e.key.toLowerCase()
 if(['arrowleft','arrowright','arrowup','arrowdown','a','d','w','s','shift'].includes(k)){keys.add(k);e.preventDefault()}
 if(k==='c'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();switchView()}
 if(k==='e'&&!e.repeat)interact()
 if(k==='m')el('map').click()
 if(k==='r'&&!e.repeat)tune()
 if(k==='h'&&ride&&!e.repeat)fx('horn')
 if(!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
  if(k==='f'&&!ride)toggleTorch()
  if(ride&&(k==='z'||k==='x')){const side=k==='z'?1:-1;turnSignal=turnSignal===side?0:side}
 }
 if(k==='j')el('journal').click()
})
window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()))
function endLook(){
 if(drag&&canvas.hasPointerCapture(drag.id))canvas.releasePointerCapture(drag.id)
 drag=null
 canvas.style.cursor=first||ride?'grab':''
}
const clearInput=()=>{gait=coastX=coastZ=0;endLook();steering=0;braking=false;keys.clear();releaseStick();vx=vz=0;speedNow=0;goal=null;path=[];auto=null}
window.addEventListener('blur',clearInput)
window.addEventListener('after-hours-chat-focus',clearInput)
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearInput()})
canvas.onpointerdown=e=>{
 if(!first&&!ride)return pickGround(e)
 if(paused()||drag||e.button!==0)return
 drag={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false}
 canvas.setPointerCapture(e.pointerId);canvas.style.cursor='grabbing'
}
canvas.onpointermove=e=>{
 if(!drag||drag.id!==e.pointerId||paused())return
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y
 if(!drag.moved&&Math.hypot(dx,dy)<4)return
 drag.moved=true;drag.x=e.clientX;drag.y=e.clientY
 const rate=e.pointerType==='touch'?.006:.004
 if(ride)headTurn=T.MathUtils.clamp(headTurn-dx*rate,-1.65,1.65)
 else yaw-=dx*rate
 if(ride)orbit=T.MathUtils.clamp(orbit+dy*rate*2,-.68,2)
 else pitch=T.MathUtils.clamp(pitch-dy*rate,-1.28,1.08)
 dirty=true
}
canvas.onpointerup=e=>{
 if(drag?.id!==e.pointerId)return
 const tap=!drag.moved
 endLook()
 if(tap&&!ride)pickGround(e)
}
canvas.onlostpointercapture=canvas.onpointercancel=e=>{if(e.pointerId===drag?.id)endLook()}
function pickGround(e){
 const camera=first?eyes:overhead
 if(!state||paused())return
 const ray=new T.Raycaster()
 if(isMurderCase()&&murderHasScene(area)){
  const rect=canvas.getBoundingClientRect();ray.setFromCamera({x:2*(e.clientX-rect.left)/rect.width-1,y:1-2*(e.clientY-rect.top)/rect.height},camera)
  stage.updateMatrixWorld(true);const hit=ray.intersectObject(stage,true)[0],eligible=markers.filter(m=>m.murderExpected===area&&m.pickBox).map(m=>({box:m.pickBox,action:m.action}))
  const picked=murderPickBox(ray.ray,eligible,hit?.distance??Infinity);if(picked){picked.action();return}
 }else ray.setFromCamera({x:2*e.clientX/innerWidth-1,y:1-2*e.clientY/innerHeight},camera)
 if(first||!ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),0),pointer))return
 go(pointer.x,pointer.z)
}
function resize(){
 const aspect=innerWidth/innerHeight
 let width=state?(area<0?Math.max(21,Math.min(28,16*aspect)):Math.max(16.6,13.6*aspect)):Math.max(31,20*aspect)
 if(!state&&aspect<1)width=Math.max(14,20*aspect)
 if(state&&handheld())width=area<0?Math.min(23,Math.max(12.8,14.5*aspect)):Math.max(14.8,12*aspect)
 if(ride)width*=1.32
 width*=area>=0?Math.max(zoom,(handheld()?14.8:16.6)/width):zoom
 camera.left=-width/2;camera.right=width/2;camera.top=width/2/aspect;camera.bottom=-camera.top;camera.updateProjectionMatrix()
 chase.aspect=aspect;chase.fov=(aspect<.85?74:58)*Math.sqrt(zoom);chase.updateProjectionMatrix()
 eyes.aspect=aspect;eyes.fov=(aspect<.85?84:72)*Math.sqrt(zoom);eyes.updateProjectionMatrix()
 output.fit();dirty=true
}
function aspectOffset(){return innerWidth<730&&innerHeight>innerWidth?7.2:-.4}
function follow(t){
 const p=actor.body.position
 if(ride)followVehicle(p,t)
 else if(first){
  const heading=yaw
  if(!goal)actor.body.rotation.y=yaw
  eyes.position.set(p.x,1.68,p.z)
  eyes.rotation.set(pitch,heading+pi,0,'YXZ')
  eyes.updateMatrixWorld()
 }
 if(!state)target.set(0,0,aspectOffset())
 else if(area>=0)target.set(0,0,-.55)
 else target.set(p.x,0,p.z-1.4)
 if(focus.distanceTo(target)>.002||dirty){
 focus.lerp(target,t);camera.position.set(9+Math.sin(last*.07)*shake,31,40+Math.cos(last*.053)*shake).add(focus);camera.updateMatrixWorld();dirty=true
 }
}
let gait=0,coastX=0,coastZ=0,restPose=null,transfer=null,lastIdle=0
const cup=local(0,0,0,()=>{cyl(0,0,0,.094,.23,cream,10,1.15);cyl(0,.12,0,.11,.028,choc);cyl(0,0,0,.104,.085,pine)})
actors.add(cup);cup.visible=false
function resetPose(){
 gait=coastX=coastZ=0;restPose=transfer=null;cup.visible=false
 actor.head.rotation.y=0;actor.body.rotation.z=0
 actor.rig.rotation.set(0,0,0);actor.rig.position.set(0,0,0)
 actor.limbs.forEach((l,i)=>{l.rotation.x=0;l.rotation.z=i===1?-.12:i===3?.12:0})
}
export function posture(kind,seat=null){
 if(ride||!state)return
 stopMotion();resetPose()
 restPose={kind,until:performance.now()+(kind==='coffee'?3300:30000),seat}
 if(seat)actor.body.rotation.y=pi
 dirty=true
}
function express(now,dt){
 const p=actor.body.position
 if(transfer){
  const t=T.MathUtils.smoothstep(now-transfer.time,0,420)
  const q=transfer.enter?t:1-t
  if(t<1){
   actor.body.visible=true
   const slide=transfer.enter?1-q:-q
   actor.rig.position.set(transfer.x*slide,Math.sin(q*pi)*.24+q*(transfer.bike?.03:-.22)-(transfer.enter&&transfer.bike?saddleLift*(1-q):0),transfer.z*slide)
   actor.rig.rotation.x=.32*Math.sin(pi*q)
   actor.rig.rotation.z=(transfer.bike?.34:.1)*Math.sin(pi*q)
   actor.limbs[2].rotation.x=-1.22*Math.sin(pi*q)
   actor.limbs[1].rotation.x=-.92*q
   dirty=true;return
  }
  resetPose();actor.body.visible=!isCar(ride)
  if(ride===2)seatRider(actor,rides[2].obj)
  dirty=true
 }
 if(ride)return
 if(restPose&&(moving||goal||now>restPose.until)){resetPose();dirty=true}
 if(!moving&&now-lastIdle<(restPose?32:75))return
 lastIdle=now
 const sit=restPose?.seat,sip=restPose?.kind==='coffee',lean=restPose?.kind==='lean'
 const target=near?.ref?.kind==='person'?near.ref:null
 const look=target?wrapAngle(Math.atan2(target.x-p.x,target.z-p.z)-actor.body.rotation.y):moving?0:Math.sin(now*.00077)*.18
 actor.head.rotation.y+=(T.MathUtils.clamp(look,-.72,.72)-actor.head.rotation.y)*Math.min(1,dt*(moving?9:22))
 actor.rig.rotation.x=moving?gait*.075:lean?-.18:0
 actor.rig.rotation.z=lean?.11:0
 actor.body.scale.y=moving?1:1+.006*Math.sin(now*.003)
 if(!moving){
  actor.rig.position.set(sit?p.x-sit.x:0,sit?-.035:0,sit?p.z-sit.z:0)
  const lift=sip?Math.min(1,(restPose.until-now)/570,(3300-restPose.until+now)/590):0
  actor.limbs.forEach((l,i)=>{
   l.rotation.x=i%2?(i===3&&sip?-2.15*lift:-.23):sit?-1.28:0
   if(i%2)l.rotation.z=(i===1?-1:1)*(sip&&i===3?-.42*lift:-.09)
  })
  cup.visible=!!sip
  if(sip){cup.position.set(.43-.23*lift,.86+.79*lift,.22+.37*lift).applyAxisAngle(up,actor.body.rotation.y).add(p);cup.rotation.y=actor.body.rotation.y}
 }
 dirty=true
}
const up=new T.Vector3(0,1,0)
function walk(person,t,pace){
 person.body.rotation.z=Math.sin(t)*.037*pace
 if(pace){person.limbs[1].rotation.z=-.12;person.limbs[3].rotation.z=.12}
 person.limbs.forEach((l,i)=>l.rotation.x=(i===0||i===3?1:-1)*Math.sin(t)*.62*pace)
 person.body.position.y=Math.abs(Math.sin(t))*.061*pace
}
let last=0,nextSound=0,lastSpeed=0
function loop(now){
 requestAnimationFrame(loop)
 let dt=Math.min(.25,(now-last)/1000);last=now
 const p=actor.body.position
 const other=people[1-me]
 if(state&&now>=nextSound){
  nextSound=now+210
  let pond=0,passing=0,car=null,walker=null,person=null
  if(!paused()&&state.partner?.[0]===area&&!state.partner[4]&&other.body.visible){
   const x=other.body.position.x-p.x,z=other.body.position.z-p.z,d=Math.hypot(x,z)
   if(d<10&&Math.hypot(other.body.position.x-state.partner[1],other.body.position.z-state.partner[2])>.045)walker={x,z,d}
  }
  if(area<0){
   for(const lake of parks)pond=Math.max(pond,1-Math.hypot((lake.x-p.x)/16,(lake.z-p.z)/11))
   for(const vehicle of traffic){
    const x=vehicle.x-p.x,z=vehicle.z-p.z,d=Math.hypot(x,z)
    if(d<(car?.d??33))car={x,z,d}
   }
   if(!paused()&&!ride)for(const neighbour of neighbours){
    const r=neighbour.friend,x=r.x-p.x,z=r.z-p.z,d=Math.hypot(x,z)
    if(d>9||!r.obj?.visible)continue
    if(d<(person?.d??6.8)&&Math.abs(neighbour.x-r.x)<3.6)person={name:r.name,friend:neighbour.name,k:r.k,d}
    if(!walker&&Math.abs(Math.cos(now*.00052+r.k))>.64)walker={x,z,d}
   }
  }
  surroundings(area<0,night,Math.min(1,pond*2),passing,{area,hour,wet:weatherNow()===1,district:Math.round(p.x/64)+3,car,walker,person,radio:venues.find(v=>Math.hypot(p.x-v.x,p.z-v.z)<9&&[4,8,11].includes(v.id))?.x-p.x})
  if(ride&&paused())engine(-1)
  if(ride&&!paused()&&lastSpeed>10&&lastSpeed-speedNow>5)fx('skid')
  lastSpeed=ride?speedNow:0
 }
 if(state&&!paused()&&!vehiclePending){
 if(freeze&&!auto)freeze=''
 day(dt)
 for(const car of traffic){
 const crossing=16+32*Math.ceil((car.x+4.9-16)/32)
 const stop=(Math.floor(hour*12)+Math.round(crossing/32)+car.k%11)%3===0
 const maxSpeed=stop?Math.min(4.6,Math.max(0,(crossing-car.x-5)*2.7)):4.6
 car.pace=(car.pace??4.6)+(maxSpeed-(car.pace??4.6))*(1-Math.exp(-dt*5))
 const next=car.x>205?-205:car.x+dt*car.pace
 const shape=vehicleBody(next,car.z,0),radius=isCar(ride)?1.23:ride?.65:.32
 // Stop the traffic before striking or enclosing the local pedestrian or parked/active vehicle.
 const obstruction=availableRides().some(other=>vehiclesOverlap(shape,bodyFor(other)))||car.lane.some(c=>c.x>next&&c.x-next<4.78)
 if(!obstruction&&(area!==-1||outsideVehicle(p.x,p.z,shape,radius)))car.x=next;else car.pace=0
 }
 
 const ticks=Math.ceil(dt/(ride?.019:.043))||1
 for(let tick=0;tick<ticks;tick++){
 let a=Number(keys.has('d')||keys.has('arrowright'))-Number(keys.has('a')||keys.has('arrowleft'))+stick[0]
 let b=Number(keys.has('s')||keys.has('arrowdown'))-Number(keys.has('w')||keys.has('arrowup'))+stick[1]
 let dx=right.x*a+forward.x*b,dz=right.z*a+forward.z*b,speed=(keys.has('shift')||Math.hypot(...stick)>.94?7.7:5.1)*dt/ticks
 if(first&&!ride){
   const turn=Number(keys.has('arrowright'))-Number(keys.has('arrowleft'))
   if(turn){yaw-=turn*dt/ticks*2.3;dirty=true}
   a-=turn
  const angle=yaw
  dx=-Math.cos(angle)*a-Math.sin(angle)*b
  dz=Math.sin(angle)*a-Math.cos(angle)*b
 }
 if(ride&&!goal){
  const sub=dt/ticks,heading=actor.body.rotation.y
  const signed=vx*Math.sin(heading)+vz*Math.cos(heading)
  const throttle=T.MathUtils.clamp(-b,-1,1)
  steering+=(T.MathUtils.clamp(-a,-1,1)-steering)*(1-Math.exp(-sub*10))
  braking=Math.abs(signed)>.5&&signed*throttle<-.05
  if(ride===2){
   const direction=heading+steering*.77*(signed<-.2?-1:1)
   dx=Math.sin(direction)*throttle;dz=Math.cos(direction)*throttle
  }
 }
 if(ride===2&&!goal){
  const yaw=actor.body.rotation.y,prior=vx*Math.sin(yaw)+vz*Math.cos(yaw)
  const next=bikeStep(p.x,p.z,yaw,prior,dx,dz,dt/ticks,(x,z,h)=>{
   if(!drivingClear(x,z,h))return false
   const shape=vehicleBody(x,z,h-pi/2,true),before=vehicleBody(p.x,p.z,yaw-pi/2,true)
   for(const person of pedestrians){
    if(Math.abs(person.x-x)>3||Math.abs(person.z-z)>3)continue
    const gap=vehicleDistance(person.x,person.z,shape)
    if(gap<.35&&gap<vehicleDistance(person.x,person.z,before)-1e-6)return false
   }
   return true
  },equipment.bike,weatherNow()===1)
  p.x=next.x;p.z=next.z;actor.body.rotation.y=next.yaw
  vx=Math.sin(next.yaw)*next.speed;vz=Math.cos(next.yaw)*next.speed
  speedNow=Math.abs(next.speed)
  if(next.hit>2)impact(next.hit)
  continue
 }
 if(ride&&!goal){
 const sub=dt/ticks,angle=actor.body.rotation.y
 const prior=vx*Math.sin(angle)+vz*Math.cos(angle)
 const throttle=T.MathUtils.clamp(-b,-1,1)
 const sport=ride===1&&equipment.car==='coupe',wagon=ride===1&&equipment.car==='estate'
 const grip=weatherNow()===1?(wagon?.93:.8):1
 const desired=throttle*(throttle<0?6:sport?19:wagon?16:17.5)
 const accel=(braking?(wagon?28:sport?24:22):throttle?(sport?14:wagon?9:10):7)*grip
 const speed=prior+T.MathUtils.clamp(desired-prior,-accel*sub,accel*sub)
 const turn=steering*T.MathUtils.clamp(speed/4,-1,1)*(2.24-.052*Math.abs(speed))*grip*(sport?1.11:wagon?.94:1)
 if(turn&&drivingClear(p.x,p.z,angle+turn*sub))actor.body.rotation.y=angle+turn*sub
 vx=Math.sin(actor.body.rotation.y)*speed;vz=Math.cos(actor.body.rotation.y)*speed
 speedNow=Math.abs(speed)
 if(speedNow>.012){
 const before=vehicleBody(p.x,p.z,angle-pi/2)
 const after=vehicleBody(p.x+vx*sub,p.z+vz*sub,actor.body.rotation.y-pi/2)
 const collision=pedestrians.some(r=>{
  if(Math.abs(r.x-p.x)>3.5||Math.abs(r.z-p.z)>3.5)return false
  const gap=vehicleDistance(r.x,r.z,after)
  return gap<(r.kind==='person'?.34:.28)&&gap<vehicleDistance(r.x,r.z,before)-1e-6
 })
 if(!collision){
 if(drivingClear(p.x+vx*sub,p.z,actor.body.rotation.y))p.x+=vx*sub;else{impact(Math.abs(vx));vx*=-.28}
 if(drivingClear(p.x,p.z+vz*sub,actor.body.rotation.y))p.z+=vz*sub;else{impact(Math.abs(vz));vz*=-.28}
 }else{vx=vz=speedNow=0;actor.body.rotation.y=angle;braking=true}
 }
 continue
 }
 if(a||b){goal=null;auto=null;path=[]}
 if(!goal&&!ride){
  const mag=Math.hypot(dx,dz),sub=dt/ticks
  if(mag>.001){coastX=dx/mag;coastZ=dz/mag}
  gait+=(mag>.001?1-gait:-gait)*(1-Math.exp(-sub*(mag>.001?12:21)))
  if(gait<.04&&!mag)gait=0
  dx=coastX*gait;dz=coastZ*gait;speed*=gait
 }else gait=coastX=coastZ=0
 if(goal){dx=goal.x-p.x;dz=goal.z-p.z;speed=Math.min(speed,Math.hypot(dx,dz))}
 let length=Math.hypot(dx,dz)
 if(length>.001){
 dx*=speed/length;dz*=speed/length
 const oldX=p.x,oldZ=p.z
 const canWalk=(x,z)=>area===-1
  ?stand(x,z)&&nearbyVehicles(x,z).every(b=>allowVehicleStep(p.x,p.z,x,z,b))
  :free(x,z)
 if(canWalk(p.x+dx,p.z))p.x+=dx
 if(canWalk(p.x,p.z+dz))p.z+=dz
 const walked=Math.hypot(p.x-oldX,p.z-oldZ)
 if(walked<.0001){if(moving){walk(actor,0,0);moving=false;dirty=true}if(goal){goal=null;auto=null;path=[]}continue}
 const turn=Math.atan2(dx,dz)-actor.body.rotation.y;if(!first||goal)actor.body.rotation.y+=Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-dt/ticks*14))
 fx("step",area>=0,keys.has('shift')||Math.hypot(...stick)>.94,groundSound(p.x,p.z));steps+=walked*2.6;walk(actor,steps,goal?1:Math.min(1,.25+gait));moving=true;dirty=true
 }else if(moving){walk(actor,0,0);moving=false;dirty=true}
 if(goal&&Math.hypot(goal.x-p.x,goal.z-p.z)<.025){
 goal=path.shift()
 if(!goal&&auto){const fn=auto;auto=null;fn();break}
 }
 }
 }
 if(state&&area<0&&!paused())updateTown(dt,now)
 if(state&&!paused())express(now,dt)
 if(state&&!state.solo&&!vehiclePending&&now-lastSent>360){
 const pos=[area,+p.x.toFixed(2),+p.z.toFixed(2),+actor.body.rotation.y.toFixed(2),ride]
 if(lastPos!==pos.join()){lastPos=pos.join();lastSent=now;send('walk',{pos})}
 }
 const visible=!state||partner?.[0]===area
 const otherRide=visible&&partner?.[4]||0
 // Draw the real shared hull once. The bike rider follows its exact vehicle
 // pose; car riders are inside and not rendered above the roof.
 const showOther=visible&&!isCar(otherRide)
 if(other.body.visible!==showOther){other.body.visible=showOther;dirty=true}
 if(state&&visible&&partner){
  const [,x,z,angle]=partner,q=other.body.position,v=rides[otherRide]
  if(otherRide===2&&v&&v.owner===1-state.seat){
   q.set(v.x,saddleLift,v.z);other.body.rotation.y=v.angle;other.body.scale.setScalar(.83)
   seatRider(other,v.obj)
  }else{
   seatRider(other,null)
   const d=Math.hypot(x-q.x,z-q.z)
   if(other.body.scale.x!==1)other.body.scale.setScalar(1)
   if(d>.015){q.x+=(x-q.x)*Math.min(1,dt*6);q.z+=(z-q.z)*Math.min(1,dt*6);walk(other,now*.012,1);dirty=true}
   else if(q.y!==0||otherRide!==2){q.y=0;walk(other,0,0)}
   if(other.body.rotation.y!==angle){other.body.rotation.y=angle;dirty=true}
  }
 }
 tickWatch(now)
 follow(1-Math.exp(-dt*7))
 if(drawer){
  const d=drawer,t=now-d.start
  if(d.serial!==areaSerial||area!==Math.floor(d.id/4)||t>1350){
   d.mesh.removeFromParent();drawer=null
  }else{
   d.mesh.position.z=d.z+.64*T.MathUtils.smoothstep(t,0,380)
   if(t>=390&&!d.used&&!paused()){d.used=true;inspect(d.id,d.item)}
  }
  dirty=true
 }
 if(!dirty)return
 dirty=false
 const view=ride?chase:first?eyes:camera
 const visibleBefore=actor.body.visible
 if(first&&!ride)actor.body.visible=false
 const outdoor=area<0
 const dark=night&&outdoor
 skyFill.color.set('#fff6f4').lerp(moon,outdoor?1-daylight():0)
 skyFill.groundColor.set(dark?'#665f86':'#b9a3b2')
 skyFill.intensity=outdoor?.64+1.06*daylight():1.06
 if(!outdoor){sun.intensity=night?.53:1.28;sun.color.set(night?'#b0c7ff':'#fff0cd')}
 const fog=outdoor&&weatherNow()===2
 dawnFog.near=view.isPerspectiveCamera?4:40;dawnFog.far=dawnFog.near+43
 scene.fog=fog?dawnFog:null
 const field=state?sources(p,stage,chunks,!outdoor,night,weatherNow()===1,availableRides(),traffic,ride,braking,{torch,angle:first?yaw:actor.body.rotation.y,fog,blackout,doorGlow,quality:output.settings.mode,clock:now,reverse:reversing,turn:turnSignal}):null
 air.update(!!state&&area<0,night,hour,weatherNow())
 try{output.paint(stage,actors,view,air,field)}finally{actor.body.visible=visibleBefore}
 if(photo){
  const done=photo;photo=null
  try{
   const print=document.createElement('canvas')
   print.width=Math.min(768,canvas.width);print.height=Math.round(print.width*canvas.height/canvas.width)
   print.getContext('2d').drawImage(canvas,0,0,print.width,print.height)
   done(print.toDataURL('image/jpeg',.78),el('location').textContent+' · '+el('clock').textContent)
  }catch{handle('feedback','Camera unavailable in this browser.')}
 }
 near=null
 const compactLabels=state&&handheld()&&area===-1?[]:null
 if(state)for(const item of markers){
 if(item.ref){item.x=item.ref.x;item.z=item.ref.z
 if(item.ref.kind==='person'){
 const r=item.ref,chat=r.k%3!==0&&Math.sin(now*.00052+r.k)>.3&&dist(r.x,r.z)>2.35
 const msg=chat?['Seen the new film?','Let’s meet at the arcade.','Is that your cat?','Hear that bell?'][r.k%4]:'Talk · '+r.name
 if(item.node.textContent!==msg)item.node.textContent=msg
 }}
 if(item.ref?.label){
  const occupied=shared()&&item.ref.owner!==null
  item.node.textContent=item.label+(occupied?' · Occupied':'')
  item.node.disabled=!!vehiclePending||occupied
 }
 item.node.hidden=!!ride||item.ref&&dist(item.x,item.z)>(item.ref.kind?7.5:13)
 if(item.node.hidden)continue
 const v=item.visual?new T.Vector3(item.visual.x,item.visual.y,item.visual.z).project(view):new T.Vector3(item.x,item.y,item.z).project(view)
 const outside=(first&&(v.z< -1||v.z>1))||Math.abs(v.x)>1.12||Math.abs(v.y)>1.12
 if(outside){
  item.node.hidden=true
  if(!first)continue
 }
 item.node.style.left=(v.x+1)*50+'%';item.node.style.top=(1-v.y)*50+'%'
 const d=item.ref?.label?vehicleDistance(p.x,p.z,bodyFor(item.ref))+.7:Math.hypot(p.x-item.x,p.z-item.z)
 if(item.quiet&&d>2.1)item.node.hidden=true
 if(!outside&&compactLabels)compactLabels.push({item,d,x:(1+v.x)*innerWidth*.5,y:(1-v.y)*innerHeight*.5})
 if(!item.node.disabled&&d<1.75&&(!near||d<near.dist))near={...item,dist:d}
 }
 if(compactLabels){
  // Keep the nearest interaction available even when its label is behind the HUD.
  const shown=[]
  for(const m of compactLabels.sort((a,b)=>a.d-b.d)){
   const crowded=shown.length>=4||m.y<108||m.y>innerHeight-62||
    shown.some(q=>Math.abs(q.x-m.x)<119&&Math.abs(q.y-m.y)<38)
   m.item.node.hidden=crowded
   if(!crowded)shown.push(m)
  }
 }
 el('act').hidden=!near&&!ride
 if(ride)el('act').textContent=demo?'Test ride · Park to return · '+Math.round(speedNow*3.6)+' km/h':vehiclePending?'Parking…':(handheld()?'Park ':'E  ·  Park ')+rides[ride].label+'  ·  '+Math.round(speedNow*3.6)+' km/h'+(isCar(ride)&&damage?' · Repair':'')
 if(near)el('act').textContent=(handheld()?'':'E   ')+(itemPrefix(near))+near.label
}
const itemPrefix=m=>m.ref?.label?'Drive ':m.ref?'':''
export function lighting(){
 const opts=output.settings
 return {opts,backend:canvas.dataset.gpu?'WebGL 2':'Software',change(prefs){
 const mode=opts.mode
 Object.assign(opts,prefs)
 if(mode!==opts.mode||!canvas.dataset.gpu)output.fit()
 try{localStorage.setItem('quay.graphics',JSON.stringify({mode:opts.mode,ao:opts.ao,sss:opts.sss}))}catch{}
 dirty=true
 }}
}
export function start(onSend,onInspect,onHandle){
 handle=onHandle
 send=onSend;inspect=onInspect
 enter(-1);people[0].body.position.set(-.85,0,2.85);people[1].body.position.set(.9,0,2.85)
 window.onresize=resize
 el('zoom').onclick=()=>{zoom=zoom===1?.75:zoom===.75?1.33:1;resize()}
 requestAnimationFrame(loop)
}
export function update(r){
 const switched=state&&(r.id!==state.id||r.caseEpoch!==state.caseEpoch)
 let fresh=!state,changed=fresh||switched||state.pages.length!==r.pages.length||state.pages.at(-1).spots.filter(s=>s.found).length!==r.pages.at(-1).spots.filter(s=>s.found).length
 if(!fresh&&r.id===MURDER_CASE_ID){const key=s=>(s?.resources??[]).map(r=>[r.id,r.examined,r.collected,r.shared]);changed=changed||JSON.stringify(key(state.story))!==JSON.stringify(key(r.story))}
 state=r;me=r.avatar;actor=people[me];actor.body.visible=!isCar(ride);partner=r.partner
 if(fresh){
  let saved=null
  try{saved=JSON.parse(sessionStorage.getItem('life'+r.code+r.seat)||'null')}catch{}
  hour=(8+Math.max(0,(Date.now()-(r.born||Date.now()))/30000))%24
  if(saved){hour=saved.hour;hygiene=saved.hygiene;rest=saved.rest;if(!shared()){damage=saved.damage||0;for(let i of [1,2])if(saved.vehicles?.[i])Object.assign(rides[i],saved.vehicles[i])}}
  if(r.solo&&location.pathname==='/night'&&!saved?.nightEntry)hour=20
  night=hour<6||hour>=18.75
  ride=0;enter(-1);actor.body.position.x=me?.85:-.85
  if(shared()){syncSharedVehicles(r,{fresh:true})}
  else if(saved){if(saved.area>=0)enter(saved.area,true);else travel(saved.x,saved.z,true)}
 }else{
  if(shared())syncSharedVehicles(r)
  if(switched){
   stopMotion()
   if(area>=0){area=-1;enter(-1,true)}
  }
  if(changed)signs()
 }
}
function saveLife(){
 if(!state)return
 const {x,z}=actor.body.position
 const vehicles=[null,...rides.slice(1,3).map(r=>({x:r.x,z:r.z,angle:r.angle}))]
 try{sessionStorage.setItem('life'+state.code+state.seat,JSON.stringify({hour,rest,hygiene,area,x,z,nightEntry:location.pathname==='/night',...(!shared()?{vehicles,damage}:{})}))}catch{}
}
window.addEventListener('pagehide',saveLife)
setInterval(saveLife,6000)
