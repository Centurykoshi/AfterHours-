import * as T from 'three'
// Physical stage metadata only. Authored facts, record contents, answers and
// eligibility remain in server story projection; no labels/times/identity
// clues are embedded in scene textures/models. Original procedural geometry.
export const MURDER_CASE_ID=9
const C='#d8c09e',WOOD='#644538',DARK='#3b3535',BRASS='#bc945d',INK='#3f5960',PAPER='#eee4ca',RED='#805449',GREEN='#4e6e62',GLO='#ffe2a2'
const roomNames=['Cinema side office','Archive workroom','Restoration office']
const parents={0:4,1:5,2:6},childs={4:0,5:1,6:2}
export const murderChildParent=area=>parents[area]??null
export const murderParentChild=area=>childs[area]??null
export const murderRoomName=area=>roomNames[area]??null
export const murderHasScene=area=>[0,1,2,4,5,6,8,12].includes(area)
export const childDoorAnchor=Object.freeze({x:5.94,z:-.12,y:2.55})
const locationIds={0:'office',1:'archive',2:'restoration',4:'cinema',5:'library',6:'workshop',8:'radio',12:'studio'}
const point=(x,z,y)=>({x,z,y})
function slot(recordId,marker,x,z,y,ax,az,shape){return {recordId,marker,point:point(x,z,y),anchor:{x:ax,z:az},shape}}
const slots={
 0:[slot('medical_brief',0,-4.25,-2.76,1.20,-4.25,-1.48,'report'),slot('victim_draft',1,-.87,-2.62,1.18,-1.10,-1.47,'sealed'),slot('access_log',2,4.25,1.15,1.19,4.25,2.38,'binder'),slot('blue_file_label',3,.87,-2.62,1.18,1.10,-1.47,'tray')],
 1:[slot('ledger_duplicate',0,-4.30,-2.85,1.19,-4.30,-1.62,'ledger'),slot('archive_register',1,4.30,-2.85,1.19,4.30,-1.62,'register'),slot('badge_issue',2,-4.45,.85,1.19,-4.45,2.08,'binder'),slot('account_query',3,4.45,.85,1.19,4.45,2.08,'note')],
 2:[slot('workshop_record',0,-4.25,-2.48,1.19,-4.25,-1.25,'session'),slot('artist_letter',1,4.25,-1.15,1.19,4.25,.08,'sealed')],
 4:[slot('projection_log',0,-4.30,-2.7,1.19,-4.30,-1.46,'cue'),slot('dispatch_record',1,4.30,-2.7,1.19,4.30,-1.46,'dispatch'),slot('office_audit',2,-4.45,1.10,1.19,-4.45,2.34,'report')],
 8:[slot('last_call',0,-4.35,-2.65,1.19,-4.35,-1.41,'transcript'),slot('studio_log',1,4.35,-2.65,1.19,4.35,-1.41,'ledger')],
 12:[slot('lobby_frame',0,-3.60,-2.40,1.19,-3.60,-1.04,'contact')]
}
function person(person,x,z,k,heading=0){return {person,point:point(x,z,1.25),anchor:{x,z:z+1.12},style:k,heading}}
const witnesses={4:[person('elias',-1.9,-2.10,2),person('usher',1.85,-2.10,3),person('cleaner',2.65,1.25,4,-.15)],5:[person('leya',-2.15,-1.05,1),person('clerk',2.15,-1.05,0)],6:[person('anika',-2.15,-1.05,5),person('supervisor',2.15,-1.05,2)],8:[person('varran',-2.45,-.25,3),person('mira',2.45,-.25,5),person('technician',0,-2.25,0)]}
export function sceneSlots(area){return slots[area]??[]}
export function sceneWitnesses(area){return witnesses[area]??[]}
export function murderCityAnchor(area,venues){const parent=murderChildParent(area)??area;const v=venues.find(v=>v.id===parent);return v?{x:v.x,z:v.z+4.16,venue:parent}:null}
export function eligibleMurderMarkers(story,area,seat,solo){
 if(!murderHasScene(area)||!Array.isArray(story?.resources)||!Array.isArray(story?.locations))return []
 const loc=story.locations.find(l=>l.area===area&&l.id===locationIds[area]);if(!loc)return []
 const out=[]
 for(const r of story.resources){
  if(r.location!==loc.id||!solo&&r.seat!==seat||typeof r.id!=='string'||typeof r.title!=='string')continue
  if(r.kind==='testimony'){
   const p=sceneWitnesses(area).find(p=>p.person===r.person);if(!p)continue
   out.push({resource:r,...p,area,recordId:r.id,witness:true})
  }else{
   const s=sceneSlots(area).find(s=>s.marker===r.marker&&s.recordId===r.id);if(!s)continue
   out.push({resource:r,...s,area,witness:false})
  }
 }
 return out
}
// Exact same interior movement predicate sampled between the character and
// the approach anchor. No old coarse auto-action shortcut through a table.
export function murderCanUseAnchor(currentArea,expectedArea,pos,anchor,isFree,ride=false){
 if(ride||currentArea!==expectedArea||!pos||!anchor||![pos.x,pos.z,anchor.x,anchor.z].every(Number.isFinite)||typeof isFree!=='function')return false
 const dx=anchor.x-pos.x,dz=anchor.z-pos.z,d=Math.hypot(dx,dz)
 if(d>.82||!isFree(anchor.x,anchor.z))return false
 const n=Math.max(1,Math.ceil(d/.12));for(let i=0;i<=n;i++)if(!isFree(pos.x+dx*i/n,pos.z+dz*i/n))return false
 return true
}
// Direct canvas clicks select the closest eligible actual prop bounding box.
// Caller separately checks nearest actual visible scene surface for occlusion.
export function murderPickBox(ray,items,closestSurface=Infinity){
 let selected=null,best=Infinity;const point=new T.Vector3()
 for(const item of items){if(!item.box)continue;const hit=ray.intersectBox(item.box,point);if(!hit)continue;const d=ray.origin.distanceTo(point);if(d<best&&d<=closestSurface+.055){best=d;selected=item}}
 return selected
}
function shell(k,area){const {box,windowFrame}=k,paint={0:'#496466',1:'#73755c',2:'#7a6a55',4:'#7b4b4b',5:'#58716a',6:'#596c71',8:'#79545d',12:'#586b79'}[area]??'#586b6a'
 box(0,-.40,0,14.44,.68,10.65,WOOD)
 for(let i=-10;i<=10;i++)box(0,-.035,i*.5,14.1,.11,.486,i%2?'#a88165':'#ad896d')
 box(0,2.05,-5.15,14.36,4.18,.30,paint);box(0,1.30,-4.94,14.25,.11,.14,BRASS);box(0,.18,-4.94,14.25,.24,.12,DARK)
 for(let s of [-1,1]){box(s*7,1.04,0,.24,2.1,10.4,paint);box(s*7,2.10,0,.31,.15,10.44,WOOD);box(s*4.2,.23,5,5.67,.46,.24,WOOD);box(s*7,.16,0,.14,.21,10.25,DARK)}
 box(0,.045,.20,4.06,.024,6.61,area===4?'#9d6260':'#63786f');box(0,.06,.20,3.84,.018,6.31,area===4?'#844c4e':'#526960');box(0,.07,4.70,2.72,.08,.75,C)
 // Quiet windows/back trim; visual room identity without text or culprit cues.
 if([0,1,2,5,6].includes(area))for(const s of [-1,1])windowFrame(s*4.56,2.68,-4.91,1.78,1.57)
}
function desk(k,x,z,w=2.16,d=1.22,finish=WOOD){const {box,block}=k
 block(x,z,w,d);box(x,.61,z,w,.13,d,finish) // lower support stretchers, open silhouette
 for(const s of [-1,1])for(const t of [-1,1])box(x+s*(w/2-.10),.54,z+t*(d/2-.10),.15,1.08,.15,DARK)
 box(x,1.13,z,w+.065,.12,d+.058,finish);box(x,1.192,z,w*.91,.025,d*.87,'#92755b')
 box(x,.98,z+d*.43,w*.82,.15,.09,finish);box(x,.98,z+d*.50,.24,.045,.05,BRASS)
}
function cabinet(k,x,z,w=2.1,d=.68){const {box,block}=k
 block(x,z,w,d);box(x,1.16,z,w,2.31,d,DARK)
 for(let j=0;j<4;j++){const y=.33+j*.54;box(x,y,z+d/2+.025,w*.91,.48,.065,WOOD);box(x,y+.11,z+d/2+.075,.26,.06,.05,BRASS)}
 box(x,2.36,z,w+.08,.13,d+.1,C)
}
function shelf(k,x,z,w=2.0,d=.68){const {box,block}=k
 block(x,z,w,d);box(x,1.32,z,w,2.64,d,DARK);box(x,1.32,z+d*.44,w-.12,2.5,.06,WOOD)
 for(let i=0;i<5;i++){const y=.32+i*.48;box(x,y,z+d*.50,w-.08,.062,.28,C);for(let j=0;j<5;j++){const zc=z+d*.55+.10;box(x-w*.39+j*w*.19,y+.18,zc,.14+(j%2)*.04,.30+(j%3)*.045,.21,[INK,RED,GREEN,BRASS,C][(j+i)%5])}}
}
function lamp(k,x,y,z){const {cyl,beam}=k;cyl(x,y+.035,z,.15,.063,BRASS,12);beam([x,y+.045,z],[x,y+.48,z],.047,DARK);beam([x,y+.48,z],[x-.16,y+.62,z],.048,DARK);cyl(x-.16,y+.57,z,.25,.25,BRASS,8,.43);cyl(x-.16,y+.435,z,.18,.027,'!'+GLO,10)}
function chair(k,x,z){const {box,block}=k;block(x,z,.65,.70);for(const a of [-1,1])for(const b of [-1,1])box(x+a*.24,.28,z+b*.25,.075,.56,.075,DARK);box(x,.60,z,.64,.10,.65,WOOD);box(x,1.0,z-.26,.64,.78,.12,WOOD);box(x,1.14,z-.27,.53,.36,.16,GREEN)}
function binder(k,c=INK,thickness=.13,size=.86){const {box,cyl}=k
 box(0,.035,0,size,.07,.66,c);box(.055,.09,0,size-.11,thickness,.60,PAPER);box(0,.09+thickness*.55,0,size,.056,.66,c);box(-size*.48,.09,0,.085,thickness+.09,.66,DARK)
 // Blank edge tabs, never evidence text, digits or identifying facts.
 for(const s of [-1,1])box(size*.44,.09,s*.20,.03,.05,.09,BRASS)
}
function document(k,color=RED,mode='clipboard'){const {box,cyl}=k
 if(mode==='sealed'){
  box(0,.022,0,.83,.045,.58,PAPER);box(0,.051,-.06,.75,.028,.38,C);cyl(0,.075,.06,.071,.026,color,10)
 }else if(mode==='note'){
  box(-.05,.021,0,.76,.038,.54,C).rotation.y=.12;box(.05,.049,.02,.66,.019,.50,PAPER).rotation.y=-.12
 }else{
  box(0,.035,0,.83,.07,.61,color);box(0,.081,.02,.72,.025,.51,PAPER);box(0,.112,-.22,.23,.04,.11,BRASS);box(0,.133,-.24,.13,.016,.04,DARK)
 }
}
function emptyTray(k){const {box}=k
 box(0,.045,0,.91,.09,.63,DARK);for(const s of [-1,1])box(s*.43,.14,0,.055,.15,.65,WOOD);box(0,.14,-.29,.86,.15,.06,WOOD);box(0,.11,.29,.86,.08,.06,WOOD);box(0,.16,.325,.38,.10,.04,C)
}
function radioConsole(k,mode){const {box,cyl,beam}=k
 if(mode==='film'){
  box(.31,.22,-.33,.38,.36,.24,DARK);cyl(.31,.53,-.34,.18,.061,INK,12).rotation.x=Math.PI/2;cyl(.31,.53,-.295,.052,.038,C,10).rotation.x=Math.PI/2
 }else if(mode==='radio'){
  box(.33,.12,-.31,.42,.22,.24,DARK);for(let j=0;j<3;j++)cyl(.21+j*.117,.25,-.31,.033,.035,BRASS,8);beam([.34,.22,-.31],[.43,.55,-.32],.024,DARK);cyl(.43,.57,-.32,.075,.13,INK,8).rotation.z=.35
 }else{
  box(.34,.13,-.34,.39,.25,.25,DARK);box(.34,.27,-.31,.35,.075,.12,INK);for(let j=0;j<3;j++)box(.23+j*.10,.30,-.29,.042,.014,.046,BRASS)
 }
}
function drawProp(k,s){const {local,box}=k,p=s.point
 return local(p.x,p.y,p.z,()=>{
  switch(s.shape){
   case 'tray':emptyTray(k);break
   case 'sealed':document(k,RED,'sealed');break
   case 'note':document(k,GREEN,'note');break
   case 'binder':binder(k,INK,.16,.93);break
   case 'ledger':binder(k,DARK,.18,.97);break
   case 'register':binder(k,GREEN,.13,.92);break
   case 'session':binder(k,RED,.12,.89);break
   case 'cue':document(k,INK,'clipboard');radioConsole(k,'film');break
   case 'dispatch':document(k,RED,'clipboard');radioConsole(k,'phone');break
   case 'transcript':document(k,INK,'clipboard');radioConsole(k,'radio');break
   case 'contact': // opaque archive sleeve on a small light table: no unseen photo/content.
    box(0,.041,0,1.11,.082,.83,DARK);box(0,.09,0,1.03,.022,.75,'!#e9dcbd');box(0,.112,0,.84,.04,.59,INK).rotation.y=.07;box(0,.14,0,.74,.019,.51,C).rotation.y=.07;break
   default:document(k,RED,'clipboard');break
  }
 })
}
function drawChildDoor(k){const {box,ball}=k
 const z=-.12;box(6.83,1.11,z,.18,2.22,1.40,DARK);box(6.73,1.06,z,.10,2.12,1.23,WOOD);box(6.65,1.12,z+.45,.045,1.68,.12,C);box(6.63,1.06,z-.45,.045,1.68,.12,C);box(6.60,1.05,z-.45,.08,.08,.10,BRASS);box(6.76,2.25,z,.22,.12,1.58,BRASS);box(6.72,.069,z,.28,.13,1.41,C)
}
export function buildMurderScene(area,k){
 if(!murderHasScene(area))return null
 const {box,cyl,beam,local,block,citizen}=k;const propNodes=[],personNodes=[]
 shell(k,area)
 const desc=sceneSlots(area)
 if(area===0){
  desk(k,-4.25,-2.76);desk(k,0,-2.74,3.48,1.57);desk(k,4.25,1.15)
  lamp(k,0,1.20,-3.09);chair(k,0,-4.17);cabinet(k,4.45,-3.67,2.06,.69)
  // Neutral secured-room details, no body/damage or speculative clues.
  box(-4.0,2.56,4.92,1.18,.14,.08,BRASS);box(0,2.80,-4.92,2.33,1.09,.14,DARK);box(0,2.80,-4.81,2.09,.85,.06,INK)
 }else if(area===1){
  for(const s of desc)desk(k,s.point.x,s.point.z)
  shelf(k,0,-4.48,3.82,.64);lamp(k,-3.74,1.20,-3.1);lamp(k,3.74,1.20,-3.1)
 }else if(area===2){
  for(const s of desc)desk(k,s.point.x,s.point.z)
  cabinet(k,0,-4.25,3.25,.70)
  desk(k,0,-2.88,2.96,1.12);for(let i=-1;i<=1;i++)box(i*.55,1.28,-2.88,.37,.15,.36,[C,WOOD,GREEN][i+1])
 }else if(area===4){
  for(const s of desc)desk(k,s.point.x,s.point.z)
  // Lobby/projection ambience. Screen and curtains are neutral decor.
  box(0,2.65,-4.82,5.48,2.36,.19,DARK);box(0,2.65,-4.69,4.75,1.88,.06,PAPER)
  for(const side of [-1,1])for(let i=0;i<5;i++)box(side*(2.12+i*.12),2.54,-4.57,.16,2.43,.22,RED)
  cabinet(k,4.04,2.96,1.75,.61);drawChildDoor(k)
 }else if(area===5){
  shelf(k,-4.42,-4.10,2.65,.71);shelf(k,4.42,-4.10,2.65,.71);shelf(k,0,-4.47,3.77,.62)
  desk(k,-4.75,1.48,2.05,1.23);lamp(k,-4.72,1.20,1.47);drawChildDoor(k)
 }else if(area===6){
  cabinet(k,-4.4,-4.05,2.4,.70);cabinet(k,4.4,-4.05,2.4,.70)
  desk(k,0,-3.56,3.85,1.17);for(let i=-2;i<=2;i++)box(i*.58,1.28,-3.56,.34,.16,.37,[C,GREEN,INK][(i+2)%3])
  desk(k,-4.75,1.50,2.12,1.18);drawChildDoor(k)
 }else if(area===8){
  for(const s of desc)desk(k,s.point.x,s.point.z)
  box(0,2.72,-4.82,4.71,1.53,.17,DARK);for(let i=-6;i<=6;i++)box(i*.33,2.72,-4.71,.14,1.37,.09,i%2?INK:WOOD)
  desk(k,4.75,2.34,1.92,1.15);for(let i=-1;i<=1;i++)cyl(4.75+i*.29,1.27,2.34,.071,.12,BRASS,8)
 }else if(area===12){
  for(const s of desc)desk(k,s.point.x,s.point.z,2.38,1.42)
  box(0,2.57,-4.82,5.38,2.68,.12,INK);for(const side of [-1,1]){beam([side*2.55,.12,-4.57],[side*2.55,3.48,-4.57],.10,DARK);beam([side*2.55,.14,-4.57],[side*1.95,.07,-4.10],.07,DARK)}
  cabinet(k,4.4,-3.68,2.18,.67);desk(k,4.75,1.55,2.12,1.18)
 }
 for(const s of desc){const node=drawProp(k,s);if(node)propNodes.push({recordId:s.recordId,node})}
 // Same neutral person models in both roles, only eligible public resource
 // metadata gets a clickable marker. No suspect is visually marked guilty.
 for(const w of sceneWitnesses(area)){
  const g=citizen(w.style);g.position.set(w.point.x,.05,w.point.z);g.rotation.y=w.heading;block(w.point.x,w.point.z,.73,.62);personNodes.push({person:w.person,node:g})
 }
 return {propNodes,personNodes,limits:[6.42,4.35,-4.32]}
}
