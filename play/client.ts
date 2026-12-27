import {durableSession as sessionStorage, safeResume, storageNotice} from './local-storage.js'
import {localAction} from './local-action.js'
import {venues} from './venues.js'
import {fx,tune} from './audio.js'
import {lighting,repair,start,update,place,mapData,travel,life} from './world.js'
const $=(s:string)=>document.getElementById(s) as any
const panel=$('panel'),current=()=>room.pages.at(-1)
let room,avatar=0,timer,pending=null,mode='',busy=false
function tell(text){
 clearTimeout(timer);$('toast').textContent=text
 timer=setTimeout(()=>$('toast').textContent='',4500)
}
function show(kind,html){
 const wasOpen=panel.open,oldMode=mode
 panel.className=kind;mode=kind;$('error').textContent='';$('page').innerHTML=html
 const heading=$('page').querySelector('h2,h3,.speaker')
 if(heading){heading.id='panel-title';heading.tabIndex=-1;panel.setAttribute('aria-labelledby',heading.id)}
 else panel.removeAttribute('aria-labelledby')
 if(!wasOpen)panel.showModal()
 if(heading&&(!wasOpen||oldMode!==kind))heading.focus({preventScroll:true})
 panel.scrollTop=0
}
$('close').onclick=()=>panel.close()
panel.onclose=()=>{if(!panel.open)mode=''}
panel.onclick=e=>{if(e.target===panel&&e.clientX<panel.getBoundingClientRect().left)panel.close()}
const unlocked=i=>!i||localStorage['solved'+i]==='1'||localStorage['solved'+(i-1)]==='1'
let draft=[],draftAct=-1,extra=0
function speech(name,line,opts=[]){
 // Keep the real game visible behind a lower conversation card. Only the
 // existing line-break separators are interpreted; case/NPC text stays text.
 show('speech','<header class="conversation-head"><span>Conversation</span><h2 class="speaker"></h2></header><p class="dialogue-line"></p><section id="responses" aria-label="Responses"></section>')
 $('page').querySelector('.speaker').textContent=name
 $('page').querySelector('.dialogue-line').textContent=String(line??'').replace(/<br\s*\/?\s*>/gi,'\n')
 for(const [label,fn] of (opts.length?opts:[['Continue',()=>panel.close()]])){
 const b=document.createElement('button');b.textContent=label;b.onclick=fn;$('responses').append(b)
 }
}
function points(){$('score').textContent=(room.points+extra)+' pts'}
const districts={83:['Lotus Pond','I found a note under the pier. The missing bell left on a red vehicle just before six. Our suspects are Tara, Jo and Ravi. Can you find who took it?'],16:['West End','My camera saw Jo leave in a blue car. Tara and Ravi both had red vehicles. The clock on the camera was right.'],66:['North End','I signed Tara in here at five thirty. We worked together until seven. Ravi was due at six but never showed up.']}
function witness(r){
 const key='bell'+room.code
 const seen=JSON.parse(sessionStorage[key]||'[]')
 const entry=districts[r.k]
 if(entry&&!seen.includes(r.k))seen.push(r.k)
 sessionStorage[key]=JSON.stringify(seen)
 const text=entry?entry[1]:'The brass bell has vanished from the boat house. Talk to the residents at Lotus Pond, West End and North End. The Map can take you there.'
 const opts=[]
 if(sessionStorage[key+'win'])return speech(r.name,'You got our bell back. It rings every morning at six now.')
 if(seen.length===3){
 for(const name of ['Tara','Jo','Ravi'])opts.push([name,()=>{
 if(name!=='Ravi')return speech(r.name,name==='Jo'?'Jo drove a blue car. The vehicle was red.':'Tara was at North End the whole time.',[['Reconsider',()=>witness(r)]])
 extra+=75;sessionStorage['bonus'+room.code]=extra;points();sessionStorage[key+'win']='yes';fx('solve')
 speech('The missing bell · +75 pts','Ravi opens his van. There’s the bell, wrapped in a towel. “I only wanted one morning to sleep in.”')
 }])
 }else opts.push(['Open map',map])
 opts.push(['Compare statements',()=>speech('The missing bell · '+seen.length+'/3',seen.map(k=>districts[k].join(' — ')).join('<br><br>')||text,[['Back',()=>witness(r)]] )])
 speech(r.name+' · The missing bell · '+seen.length+'/3',text+(seen.length===3?' Who took the bell?':'<br>Still to visit — '+Object.keys(districts).filter(k=>!seen.includes(+k)).map(k=>districts[k][0]).join(', ')),opts)
}

// Authored statements live on the server. Only the seat's actual acquired
// clues are offered for a challenge, never the hidden answer or target.
function interviewLeads(){
 const a=current(),topics=(a.interviews||[]).filter(t=>t.active&&!t.challenged)
 if(!topics.length)return speech('Interview leads','No open witness interviews for your current case file.',[['Review journal',journal]])
 speech('Interview leads','Speak with these witnesses in town. Their recollection is not proof; compare it with your own evidence.',topics.map(t=>{
  const v=venues.find(v=>v.id===t.venue)
  return [(t.heard?'Revisit ':'Visit ')+(v?.name||t.host)+' · '+t.title,()=>openInterview(t.id)]
 }).concat([['Review journal',journal]]))
}
async function openInterview(topicId){
 const t=(current().interviews||[]).find(t=>t.id===topicId)
 if(!t||!t.active)return
 const v=venues.find(v=>v.id===t.venue)
 if(!v)return
 if(mapData().area!==v.id){
  return speech(t.host+' · '+v.name,'Visit the witness in the building to ask about '+t.title.toLowerCase()+'.',[
   ['Travel to '+v.name,()=>{panel.close();travel(v.x,v.z+4.26)}],['Review journal',journal]])
 }
 // The regular NPC marker/venue action invokes this same function.
 if(!t.heard)await send('interview',{topic:t.id})
 const seen=(current().interviews||[]).find(x=>x.id===topicId)
 if(!seen?.heard)return
 showInterview(seen)
}
function showInterview(t){
 const v=venues.find(v=>v.id===t.venue)
 if(!v)return
 const title=t.host+' · '+t.title
 if(t.challenged)return speech(title,t.correction,[['Review journal',journal],['Back to host',()=>visit('host',v)]])
 speech(title,t.claim+'<br><br>'+t.followup,[
  ['Present evidence',()=>showInterviewEvidence(t.id)],['Review journal',journal],['Back to host',()=>visit('host',v)]])
}
function showInterviewEvidence(id){
 const t=(current().interviews||[]).find(t=>t.id===id)
 if(!t?.heard||!t.active)return
 if(t.challenged)return showInterview(t)
 const options=(t.evidenceOptions||[]).map(e=>[e.label,async()=>{
  await send('challenge',{topic:t.id,evidence:e.id})
  const updated=(current().interviews||[]).find(x=>x.id===id)
  if(updated?.challenged){fx('find');showInterview(updated)}
  // On a mismatched record the normal server error remains on screen.
 }])
 speech(t.host+' · Cross-check the statement',t.claim+'<br><br>'+(options.length?'Which acquired record directly corrects this statement?':'Find and file evidence first, then return to the witness.'),options.concat([['Back to interview',()=>showInterview(t)],['Review journal',journal]]))
}

function interact(kind,r){
 if(kind==='travelBlocked'){tell('No clear destination nearby. Try a different entrance or street.');return}
 if(kind==='blockedVehicle'){tell('No room to enter or exit here. Move to a clear side of the vehicle.');return}
 if(kind==='damage'){tell('Windshield shattered · Visit Motor Works on the map for repairs.');return}
 if(kind==='host'||kind==='shelf')return visit(kind,r)
 const a=current()
 if(kind==='routine'){
 life(r)
 speech('Home · '+r,{'Sleep':'Morning light spills across the bedroom. You wake up at seven, fully rested.','Brush teeth':'Mint toothpaste, a clean toothbrush and a much better morning.','Take a bath':'The last of the street dust swirls away. Hygiene restored.','Radio':'Lantern Quay FM · Press R to toggle the radio anywhere in town.','Read':'Ten quiet minutes with a detective novel. You feel a bit more rested.'}[r]);return
 }
 const tip=a.spots.find(s=>!s.found),where=tip&&place(room.id,tip.id).split(' · ')
 const key='visit-'+room.code+'-'+room.pages.length+'-'+kind+'-'+r.k
 const prize=()=>{if(!sessionStorage[key]){sessionStorage[key]='1';extra+=5;sessionStorage['bonus'+room.code]=extra;points();fx('find')}}
 if(kind==='pet'){
 const cat=r.kind==='cat'
 speech(r.name+' · '+r.kind,cat?'The cat blinks slowly and nudges your hand.':'A wagging tail. A muddy paw. A clear invitation.',[['Pet '+r.name,()=>{prize();speech(r.name,cat?'A warm purr. '+r.name+' rolls onto the pavement.':'You scratch behind both ears. '+r.name+' leans against your knee.')}],['Follow tracks',()=>speech(r.name,tip?'Paw prints lead toward '+where[0]+'.':'The trail goes cold. Time to compare clues.')]]);return
 }
 const greetings=['I was opening the shop when I saw the lights. You’re the detective, right?','Keep off the grass by the pond. I lost a shoe in there last week.','You just missed the last bus. Lucky you brought wheels.','The lamps come on at dusk. You can see the street reflected in the water.','I know that look. You’re working on '+room.title+', aren’t you?','I heard the radio host asking about you. Have you got a minute?']
 speech(r.name,greetings[r.k%6],[['Ask for a lead',()=>{
 prize();speech(r.name,tip?'Your case file points to '+where[0]+'. Check the '+where[1].toLowerCase()+'. I wasn’t a direct witness.':'You’ve gathered your marked evidence. Compare the records before making a theory.',[['Present theory',deduce],['My journal',journal]])
 }],...((a.interviews||[]).some(t=>t.active&&!t.challenged)?[['Witness leads',interviewLeads]]:[]),['The missing bell',()=>witness(r)],['Ask about town',()=>speech(r.name,['Your house is a block south of the crossroads. Blue roof with flower pots.','Your red car has two little lights on the roof. The others belong to neighbours.','Open the map and pick a place to travel there.','The radio host keeps asking about a bicycle. Try pressing R.'][r.k%4])],['Present theory',deduce]])
}
function result(){
 const a=current(),done=room.pages.length===4
 speech((done?'Case closed':'Correct deduction')+' · '+(room.points+extra)+' pts',a.reveal,[[done?'Back to cases':room.ready[room.seat]?'Waiting for partner':'Next act',()=>done?quit():send('next')],['See proof',()=>{tab=5;query='';filter='All';journal()}]])
}
function deduce(){
 const a=current(),clue=a.spots.find(s=>!s.found)
 if(a.answers)return result()
 if(clue||room.otherLeft||!room.solo&&!room.online)return speech('Case desk',
 clue?'Search '+place(room.id,clue.id)+' before making your deduction.':!room.online&&!room.solo?'Your partner has not joined yet. Share the room code to open their case file.':'Your partner is still looking for evidence. Compare your own findings or share a note.',
 [['Map',map],['Review clues',()=>{tab=1;journal()}],...(!room.solo&&!room.online?[['Copy room code',()=>$('code').click()]]:[])])
 if(draftAct!==room.pages.length){draftAct=room.pages.length;draft=a.fields.map(()=>[])}
 const i=a.choices.findIndex((c,j)=>draft[j].length<c.count),opts=[]
 if(i>=0){
 for(const word of a.choices[i].options)if(!draft[i].includes(word))opts.push([word,()=>{draft[i].push(word);fx('paper');deduce()}])
 }else opts.push(['Confirm theory',()=>send('answer',{values:draft.map(xs=>xs.join(' '))})])
 if(draft.some(xs=>xs.length))opts.push(['Undo',()=>{draft.slice().reverse().find(xs=>xs.length).pop();deduce()}],['Clear',()=>{draftAct=-1;deduce()}])
 opts.push(['Review clues',journal])
 speech(i<0?'Ready to submit':a.fields[i]+' · '+(draft[i].length+1)+' / '+a.choices[i].count,
 i<0?'Check your theory against the evidence, then confirm it.':'Choose the next slot. The order below is your current theory; you can undo or clear before submitting.',opts)
 panel.classList.add('deduction')
 const slots=document.createElement('section');slots.className='deduction-slots';slots.setAttribute('aria-label','Your current theory')
 a.fields.forEach((field,j)=>{
 const row=document.createElement('div');row.className='slot-row'
 const label=document.createElement('h3');label.textContent=field;row.append(label)
 const cells=document.createElement('div');cells.className='slot-cells'
 for(let k=0;k<a.choices[j].count;k++){
 const cell=document.createElement('span');cell.className='slot'+(draft[j][k]?' filled':i===j&&k===draft[j].length?' active':'')
 cell.textContent=(k+1)+' · '+(draft[j][k]||'—');cells.append(cell)
 }
 row.append(cells);slots.append(row)
 })
 $('responses').before(slots)
}
const MAP_HALF_X=208,MAP_HALF_Z=132,MAP_SCALE=3
let mapPaper,waypoint=null,waypointRoom='',mapChoice=null,liveMap=null
const clampMap=(v,limit)=>Math.max(-limit,Math.min(limit,v))
function townPosition(d,area,x,z){
 if(area===-1)return {x,z,inside:false}
 const venue=venues.find(v=>v.id===area),at=venue?[venue.x,venue.z]:area===3?d.home:d.houses[area]
 // Interiors use a local coordinate system. Mark the actual exterior door,
 // never plot an interior's local x/z as a false town position.
 return at?{x:at[0],z:at[1]+4.15,inside:true,area}:null
}
function navState(d){
 const player=townPosition(d,d.area,d.p.x,d.p.z)
 const partner=Array.isArray(d.partner)&&d.partner.length>=4&&d.partner.slice(0,4).every(Number.isFinite)?townPosition(d,d.partner[0],d.partner[1],d.partner[2]):null
 return {player,partner,heading:Number.isFinite(d.facing)?d.facing:0}
}
function readWaypoint(){
 const id=room?room.code+':'+room.seat:''
 if(waypointRoom!==id){
 waypointRoom=id;waypoint=null
 try{const w=JSON.parse(sessionStorage['waypoint:'+id]||'null')
 if(w&&Number.isFinite(w.x)&&Number.isFinite(w.z)&&Math.abs(w.x)<=MAP_HALF_X&&Math.abs(w.z)<=MAP_HALF_Z&&typeof w.label==='string')waypoint={x:w.x,z:w.z,label:w.label.slice(0,100)}
 }catch{}
 }
 return waypoint
}
function setWaypoint(w){
 readWaypoint();waypoint=w?{x:clampMap(w.x,MAP_HALF_X),z:clampMap(w.z,MAP_HALF_Z),label:String(w.label).slice(0,100)}:null
 try{if(waypoint)sessionStorage['waypoint:'+waypointRoom]=JSON.stringify(waypoint);else sessionStorage.removeItem('waypoint:'+waypointRoom)}catch{}
 paintMiniMap()
}
function navigationPins(d,a){
 const pins=[]
 d.houses.forEach(([x,z],i)=>{
 const spots=a.spots.filter(s=>Math.floor(s.id/4)===i),left=spots.filter(s=>!s.found).length
 pins.push({id:'case-'+i,kind:left?'lead':'case',label:d.names[i],detail:left?left+' evidence locations left':spots.length?'Evidence complete':'Case location',x,z:z+4.15})
 })
 for(const v of venues)pins.push({id:'venue-'+v.id,kind:'venue',label:v.name,detail:'Public interior',x:v.x,z:v.z+4.26})
 for(const t of a.interviews||[]){
 if(!t.active||t.challenged)continue
 const v=venues.find(v=>v.id===t.venue)
 if(v)pins.push({id:'witness-'+t.id,kind:'witness',label:t.host+' · '+t.title,detail:v.name+(t.heard?' · Present evidence':' · Interview'),x:v.x,z:v.z+4.26})
 }
 pins.push({id:'home',kind:'home',label:'Home',detail:'Your house',x:d.home[0],z:d.home[1]+4.15})
 for(const v of d.rides.slice(1))pins.push({id:'ride-'+v.label,kind:'vehicle',label:v.label,detail:'Your transport',x:v.x,z:v.z})
 for(const [label,x,z] of [['Lotus Pond',32,26],['North End',0,-116],['Market',64,3],['West End',-160,3],['South End',0,124]])pins.push({id:'district-'+label,kind:'district',label,detail:'Town landmark',x,z})
 return pins
}
function mapBackground(d){
 if(mapPaper)return mapPaper
 const canvas=document.createElement('canvas')
 canvas.width=416*MAP_SCALE;canvas.height=264*MAP_SCALE
 const g=canvas.getContext('2d')
 g.scale(MAP_SCALE,MAP_SCALE);g.translate(MAP_HALF_X,MAP_HALF_Z)
 const rect=(x,z,w,h,fill,stroke)=>{g.fillStyle=fill;g.fillRect(x-w/2,z-h/2,w,h);if(stroke){g.strokeStyle=stroke;g.lineWidth=.3;g.strokeRect(x-w/2,z-h/2,w,h)}}
 rect(0,0,416,264,'#e6d4a8')
 // Survey grid, not invented topography. All roads and lots are the actual
 // world street blocks; ponds reflect garden() ellipse radii.
 g.strokeStyle='#b8a777';g.lineWidth=.13;g.setLineDash([1.1,3.5])
 for(let x=-192;x<=192;x+=32){g.beginPath();g.moveTo(x,-132);g.lineTo(x,132);g.stroke()}
 for(let z=-120;z<=120;z+=24){g.beginPath();g.moveTo(-208,z);g.lineTo(208,z);g.stroke()}
 g.setLineDash([])
 for(const {x,z} of d.streets){
 rect(x,z+3,32,6.4,'#a38c63');rect(x+16,z,6.4,24,'#a38c63')
 }
 for(const {x,z} of d.streets){
 rect(x,z+3,32,4.8,'#f0e2bc');rect(x+16,z,4.8,24,'#f0e2bc')
 }
 for(const l of d.lots)rect(l.x,l.z,6.8,l.tower?7.36:5.4,l.tower?'#825f49':'#b99c73','#795d40')
 for(const [x,z] of d.houses)rect(x,z,6.55,4.9,'#8d6b4b','#634b37')
 for(const p of d.parks){
 g.fillStyle='#c2b782';g.beginPath();g.ellipse(p.x,p.z,10.3,5.17,0,0,Math.PI*2);g.fill()
 g.fillStyle='#86a29b';g.strokeStyle='#657e76';g.lineWidth=.35;g.beginPath();g.ellipse(p.x,p.z,9.7,4.75,0,0,Math.PI*2);g.fill();g.stroke()
 g.strokeStyle='#b9cec0';g.lineWidth=.3
 for(let k=-2;k<=2;k++){g.beginPath();g.moveTo(p.x-5,p.z+k*1.2);g.lineTo(p.x+5,p.z+k*1.2);g.stroke()}
 }
 // Actual district names from the original world. Stylized cartographic
 // lettering only; no external or game reference map assets.
 g.font='italic 4.5px Georgia,serif';g.textAlign='center';g.fillStyle='#6e573c'
 for(const [name,x] of [['West End',-192],['Harbour',-128],['Old Town',-64],['Lantern Quay',0],['Market',64],['East Bank',128],['Orchard',192]])g.fillText(name,x,-106)
 g.font='600 3.4px Georgia,serif';g.fillText('LOTUS POND',32,13)
 g.strokeStyle='#766044';g.lineWidth=.5;g.strokeRect(-207,-131,414,262)
 mapPaper=canvas;return canvas
}
function markMap(g,p,selected=false,size=3.2){
 const color={lead:'#8d402c',case:'#785b38',witness:'#8d402c',venue:'#355d58',home:'#536844',vehicle:'#594b72',district:'#6b604b',player:'#19343b',partner:'#75366b',waypoint:'#963d2e'}[p.kind]||'#775c3e'
 g.save();g.translate(p.x,p.z);g.fillStyle=color;g.strokeStyle='#f9edcc';g.lineWidth=.75
 g.beginPath()
 if(['lead','witness','waypoint'].includes(p.kind)){g.moveTo(0,-size-1);g.lineTo(size,0);g.lineTo(0,size+1);g.lineTo(-size,0);g.closePath()}
 else if(p.kind==='vehicle'||p.kind==='venue'){g.rect(-size*.75,-size*.75,size*1.5,size*1.5)}
 else{g.arc(0,0,size*.8,0,Math.PI*2)}
 g.fill();g.stroke()
 if(selected){g.strokeStyle='#63281e';g.lineWidth=.75;g.beginPath();g.arc(0,0,size+2,0,Math.PI*2);g.stroke()}
 g.restore()
}
function drawMap(canvas,d,pins,choice=null){
 const g=canvas.getContext('2d'),background=mapBackground(d),scale=canvas.width/416
 g.setTransform(1,0,0,1,0,0);g.drawImage(background,0,0,canvas.width,canvas.height)
 g.setTransform(scale,0,0,scale,canvas.width/2,canvas.height/2)
 for(const p of pins)markMap(g,p,choice?.id===p.id, p.kind==='lead'||p.kind==='witness'?3.9:2.6)
 const way=readWaypoint();if(way)markMap(g,{...way,kind:'waypoint'},true,4.8)
 const {player,partner,heading}=navState(d)
 if(!player)return
 if(partner)markMap(g,{...partner,kind:'partner'},false,3.5)
 if(player.inside)markMap(g,{...player,kind:'player'},false,3.9)
 else{
 g.save();g.translate(player.x,player.z);g.rotate(-heading);g.fillStyle='#183039';g.strokeStyle='#fff2cb';g.lineWidth=.8
 g.beginPath();g.moveTo(0,4.6);g.lineTo(-3.2,-2.8);g.lineTo(0,-1.4);g.lineTo(3.2,-2.8);g.closePath();g.fill();g.stroke();g.restore()
 }
 if(choice&&!pins.some(p=>p.id===choice.id))markMap(g,{...choice,kind:'waypoint'},true,3.8)
 // North is negative world z. This compass is geometry, not a copied icon.
 g.save();g.translate(191,-110);g.fillStyle='#5e4936';g.strokeStyle='#5e4936';g.lineWidth=.55
 g.beginPath();g.moveTo(0,-6);g.lineTo(-2.1,2);g.lineTo(0,.3);g.lineTo(2.1,2);g.closePath();g.fill()
 g.font='600 4.1px Georgia,serif';g.textAlign='center';g.fillText('N',0,-8);g.fillText('S',0,7);g.restore()
}
function paintMiniMap(){
 if(!room||document.hidden)return
 if(panel.open){if(mode==='map')liveMap?.();return}
 const canvas=$('minimap-canvas');if(!canvas)return
 const d=mapData(),g=canvas.getContext('2d'),{player,partner,heading}=navState(d),background=mapBackground(d),w=canvas.width,h=canvas.height,span=72,scale=w/span
 if(!player)return
 g.setTransform(1,0,0,1,0,0);g.fillStyle='#e6d4a8';g.fillRect(0,0,w,h);g.save()
 g.beginPath();g.arc(w/2,h/2,w/2,0,Math.PI*2);g.clip()
 g.setTransform(scale,0,0,scale,w/2-player.x*scale,h/2-player.z*scale)
 g.drawImage(background,-MAP_HALF_X,-MAP_HALF_Z,416,264)
 for(const p of navigationPins(d,current()))if(Math.hypot(p.x-player.x,p.z-player.z)<span*.65&&p.kind!=='district')markMap(g,p,false,2)
 if(partner&&Math.hypot(partner.x-player.x,partner.z-player.z)<span*.65)markMap(g,{...partner,kind:'partner'},false,2.8)
 const way=readWaypoint()
 if(way){
 const dx=way.x-player.x,dz=way.z-player.z,dist=Math.hypot(dx,dz),f=dist>span*.42?span*.42/dist:1
 markMap(g,{kind:'waypoint',x:player.x+dx*f,z:player.z+dz*f},true,2.6)
 }
 g.restore();g.setTransform(1,0,0,1,0,0);g.save();g.translate(w/2,h/2)
 g.fillStyle='#19343b';g.strokeStyle='#fff2cb';g.lineWidth=1.8
 if(player.inside){g.beginPath();g.arc(0,0,6,0,Math.PI*2);g.fill();g.stroke()}
 else{g.rotate(-heading);g.beginPath();g.moveTo(0,10);g.lineTo(-7,-6);g.lineTo(0,-2);g.lineTo(7,-6);g.closePath();g.fill();g.stroke()}
 g.restore();g.fillStyle='#6e4932';g.font='bold 17px Georgia,serif';g.textAlign='center';g.fillText('N',w/2,20)
 $('waypoint-label').textContent=way?(Math.hypot(way.x-player.x,way.z-player.z)<5?'Waypoint nearby':'Waypoint · '+way.label):player.inside?'Inside · marker at entrance':'Town map'
}
function map(){
 let d=mapData(),pins=navigationPins(d,current());let category='all',mapSig=''
 const currentWaypoint=readWaypoint()
 mapChoice=currentWaypoint?{...currentWaypoint,id:'waypoint-selection',kind:'point',detail:'Your waypoint'}:pins.find(p=>p.kind==='lead'||p.kind==='witness')||pins[0]
 show('map','<small>Lantern Quay · Town survey</small><h2>Map & navigation</h2><div class="map-layout"><section class="map-sheet"><canvas id="atlas" width="1248" height="792" aria-label="Town map; north is up. Choose a destination from the list for keyboard access."></canvas><div class="map-key"><span><i class="key-lead"></i> Case lead / witness</span><span><i class="key-venue"></i> Interior</span><span><i class="key-player"></i> You</span><span><i class="key-partner"></i> Partner</span></div><p id="map-location"></p></section><aside class="map-aside"><h3>Destinations</h3><div id="map-filters" class="tools" aria-label="Map filters"></div><div id="dest" role="list"></div><section class="map-selected"><small>Selected destination</small><h3 id="map-choice"></h3><p id="map-detail"></p><div class="tools"><button id="map-waypoint">Set waypoint</button><button id="map-travel" class="hot">Fast travel</button></div><button id="map-clear">Clear waypoint</button></section></aside></div><p class="map-help">Choose a marked place or click the map to set a point. The waypoint guides direction on your mini-map; it is not a calculated road route.</p>')
 const atlas=$('atlas');atlas.style.cursor='crosshair'
 const visible=()=>pins.filter(p=>category==='all'||category==='leads'&&['lead','case','witness'].includes(p.kind)||category==='places'&&['venue','district','home'].includes(p.kind)||category==='transport'&&p.kind==='vehicle')
 function refresh(){
 const list=visible();drawMap(atlas,d,list,mapChoice)
 $('map-choice').textContent=mapChoice?.label||'Select a destination'
 $('map-detail').textContent=mapChoice?.detail||''
 $('map-waypoint').disabled=!mapChoice;$('map-travel').disabled=!mapChoice
 $('map-clear').disabled=!readWaypoint()
 $('dest').replaceChildren()
 for(const p of list){const b=document.createElement('button');b.textContent=p.label;b.title=p.detail;b.className='map-destination'+(mapChoice?.id===p.id?' active':'');b.setAttribute('aria-pressed',String(mapChoice?.id===p.id));b.onclick=()=>{mapChoice=p;refresh()};$('dest').append(b)}
 for(const b of $('map-filters').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.category===category))
 }
 for(const [id,label] of [['all','All'],['leads','Case'],['places','Places'],['transport','Transport']]){
 const b=document.createElement('button');b.textContent=label;b.dataset.category=id;b.onclick=()=>{category=id;refresh()};$('map-filters').append(b)}
 function locationLine(){
 const n=navState(d);$('map-location').textContent='You: '+(n.player.inside?'inside '+($('location').textContent||'building')+' (entrance marker)':'outdoors')+(n.partner?' · Partner '+(n.partner.inside?'inside a building (entrance marker)':'outdoors'):'')
 }
 liveMap=()=>{
 if(!atlas.isConnected)return
 const next=mapData(),nextPins=navigationPins(next,current()),sig=JSON.stringify([next.area,next.p.x,next.p.z,next.facing,next.partner,nextPins.map(p=>[p.id,p.x,p.z,p.detail])])
 if(sig===mapSig)return
 mapSig=sig;d=next
 const listChanged=JSON.stringify(pins)!==JSON.stringify(nextPins);pins=nextPins
 if(mapChoice)mapChoice=pins.find(p=>p.id===mapChoice.id)||mapChoice
 if(listChanged)refresh();else drawMap(atlas,d,visible(),mapChoice)
 locationLine()
 }
 locationLine()
 atlas.onclick=e=>{
 const rect=atlas.getBoundingClientRect(),x=clampMap((e.clientX-rect.left)*416/rect.width-208,208),z=clampMap((e.clientY-rect.top)*264/rect.height-132,132)
 const close=visible().map(p=>({p,d:Math.hypot(p.x-x,p.z-z)})).sort((a,b)=>a.d-b.d)[0]
 mapChoice=close&&close.d<6?close.p:{id:'map-point',kind:'point',label:'Map point',detail:'Selected town coordinate',x,z};refresh()
 }
 $('map-waypoint').onclick=()=>{if(mapChoice){setWaypoint(mapChoice);panel.close();tell('Waypoint set · '+mapChoice.label)}}
 $('map-clear').onclick=()=>{setWaypoint(null);refresh()}
 $('map-travel').onclick=()=>{if(mapChoice){const {x,z}=mapChoice;panel.close();const ok=travel(x,z);if(ok===false)tell('No clear route to that point. Try a marked destination.')}}
 refresh()
}
$('map').onclick=map;$('minimap-open').onclick=map;$('deduce').onclick=deduce
$('radio').onclick=()=>{tune();tell('Lantern Quay FM · Tap Radio to toggle')}

function quit(){if(room?.solo&&!(room.pages.length===4&&current().answers))sessionStorage['resume'+room.id]=sessionStorage.quay;sessionStorage.removeItem('quay');location.reload()}
$('leave').onclick=()=>{
 show('exit','<h2>Return to the quay?</h2><p>Your solo case, journal and town progress are saved in this browser. No cloud or online co-op in this preview.</p><button id="quit">Leave case</button>')
 $('quit').onclick=quit
}
$('code').hidden=true
;['mira','arjun'].forEach((id,i)=>$(id).onclick=()=>{avatar=i;$('mira').classList.toggle('chosen',!i);$('arjun').classList.toggle('chosen',!!i)})
$('solo').onclick=async()=>{
 const k='resume'+$('cases').selectedIndex,raw=sessionStorage[k],v=safeResume(raw)
 if(v){if(await send('join',v))sessionStorage.removeItem(k);return}
 if(raw){storageNotice('This saved case pointer is damaged. It was not erased.');return}
 if($('cases').length&&unlocked($('cases').selectedIndex))await send('create',{id:$('cases').selectedIndex,avatar,solo:true})
}
async function send(type,props={}){
 const silent=['sync','walk'].includes(type)
 if(!silent&&busy)return false
 const msg=JSON.stringify({type,index:(room?.pages.length||0)-1,...room&&{code:room.code,key:room.key,version:room.version},...props})
 if(!silent)busy=true
 try{
 const payload=await localAction(JSON.parse(msg)),accepted=type==='note'?confirmedNoteReceipt(payload,props.noteId):payload.type!=='error';receive(payload);return accepted
 }catch{if(!silent){pending=null;tell('Local action could not be saved. Please retry.');if(panel.open)$('error').textContent='Local action could not be saved. Please retry.'}return false}
 finally{if(!silent)busy=false}
}
function objective(r){
 const a=r.pages.at(-1),lead=a.spots.find(s=>!s.found),found=a.spots.filter(s=>s.found).length
 const text=a.answers?(r.pages.length===4?'Case resolved · read your proof':r.ready[r.seat]?'Theory confirmed · waiting for partner':'Theory confirmed · next act'):
 lead?'Investigate '+place(r.id,lead.id):!r.solo&&!r.online?'Invite your partner':r.otherLeft?'Partner gathering evidence · compare notes':'All evidence filed · build your theory'
 if($('objective').textContent!==text)$('objective').textContent=text
 $('objective').title='Open case brief: '+text
 $('objective').setAttribute('aria-label',text+' · Open case brief')
 const progress=found+'/'+a.spots.length+' evidence'+(r.solo?'':r.online?' · Partner '+r.otherLeft+' left':' · Duo seat not joined')
 if($('caseprogress').textContent!==progress)$('caseprogress').textContent=progress
 $('objective').onclick=()=>{tab=0;query='';filter='All';journal()}
}
function receive(r){
 if(r.type==='menu'){
 const list=$('cases')
 list.replaceChildren(...r.cases.map(c=>new Option(c.title)))
 list.onchange=()=>{
 const i=list.selectedIndex
 $('pitch').textContent=r.cases[i].hook
 $('number').textContent='Case 0'+(i+1)+' / 09'+(localStorage['solved'+i]?' · Closed':'')
 $('title').textContent=r.cases[i].title
 $('solo').disabled=!unlocked(i)
 if(unlocked(i))$('solo').lastChild.textContent=sessionStorage['resume'+i]?'Resume':'Play solo'
 if(!unlocked(i))$('number').textContent='Locked · Solve case 0'+i
 localStorage.caseIndex=i
 }
 list.selectedIndex=unlocked(Number(localStorage.caseIndex))?Number(localStorage.caseIndex):0
 for(const [id,step] of [['back',-1],['forward',1]] as const)$(id).onclick=()=>{list.selectedIndex=(list.selectedIndex+step+list.length)%list.length;list.onchange();fx('paper')}
 list.onchange();return
 }
 if(r.type==='error'){
 pending=null
 if(panel.open)$('error').textContent=r.message
 else tell(r.message)
 if(!room&&sessionStorage.quay){storageNotice('Cannot resume the saved case. The saved data is unchanged.');setTimeout(()=>send('menu'),50)}
 return
 }
 if(r.type!=='room'||room&&r.version<=room.version)return
 const old=room,prev=old&&current(),wasResume=!old&&!!sessionStorage.quay
 room=r;update(r);extra=Number(sessionStorage["bonus"+room.code]||0);points()
 const a=current(),n=a.spots.filter(s=>s.found).length
 if(!old){
 $('sound').classList.add('active')
 sessionStorage.quay=JSON.stringify({key:r.key,code:r.code})
 document.body.className='playing';panel.close()
 $('code').hidden=r.solo;$('code').textContent='Room '+r.code
 }
 $('meta').textContent=r.title+' · '+r.pages.length+'/4'
 $('counts').textContent=(r.avatar?'Century':'Punno')+' · '+r.role+(r.solo?'':!r.online?' · Waiting for partner':' · Partner '+(r.partner?.[0]>=0?(r.partner[0]===3?'at Home':'in '+(venues[r.partner[0]-4]?.name||place(r.id,r.partner[0]*4)).split(' · ')[0]):'outside'))
 objective(r)
 if(!old||old.pages.length!==r.pages.length){
 panel.close();tell(a.name+' · Search ◆ locations or use Map to explore.')
 if(!wasResume&&!a.answers){tab=0;query='';filter='All';journal()}
 }
 if(pending!==null){
 const s=a.spots.find(s=>s.id===pending)
 if(s?.found){pending=null;fx('find');inspect(s.id,s)}
 }
 if(a.answers&&!prev?.answers){if(old)fx('solve');if(r.pages.length===4)localStorage['solved'+r.id]='1';result()}
 else if(old&&mode==='journal'&&panel.open){
 if(a.hints.length!==prev?.hints.length||old.ready.join()!==r.ready.join()||old.otherLeft!==r.otherLeft||old.online!==r.online||a.spots.filter(s=>s.found).length!==prev.spots.filter(s=>s.found).length||JSON.stringify(a.interviews)!==JSON.stringify(prev.interviews)||JSON.stringify(a.corroborated)!==JSON.stringify(prev.corroborated)){const y=panel.scrollTop;journal();panel.scrollTop=y}
 else if(old.notes.length!==r.notes.length||old.notes.at(-1)!==r.notes.at(-1))notes()
 }
}
function inspect(id,s){
 if(s&&!s.found){pending=id;send('find',{spot:id});return}
 const junk=['A tax return for a cat named Chairman Meow.','A cricket commentary from last summer.','Three left shoes and a very small umbrella.','A bookmark halfway through How to Finish Things.']
 show('speech','<small>'+(s?'Evidence filed':'Nothing relevant')+'</small><h2>'+place(room.id,id)+'</h2>'+(s?s.lines.map(l=>'<p>'+l+'</p>').join(''):'<p>'+junk[id%4]+'</p>')+'<button id="resume">Keep searching</button> <button id="read" class="hot">Journal</button>')
 $('resume').onclick=()=>panel.close();$('read').onclick=()=>{tab=1;query='';filter='Found';journal()}
}
const catalog=venues.flatMap(v=>v.items.map((name,i)=>({v,i,name,id:v.id+'-'+i,k:i<3?0:i<6?1:i<8?2:3})))
const collected=id=>localStorage['quay.find.'+id]==='1'
function visit(kind,r){
 const v=r.v||r
 if(kind==='host'){
 const options=[['Browse collection',()=>{tab=3;query=v.name;journal()}],['Ask for a lead',()=>{const clue=current().spots.find(s=>!s.found);speech(v.host,clue?'Last time I saw the inspector she was checking '+place(room.id,clue.id)+'. Try there.':'You’ve searched your locations. Ready to compare notes?',[['Deduce',deduce]])}]]
 for(const t of (current().interviews||[]).filter(t=>t.active&&t.venue===v.id))options.unshift([t.challenged?'Review · '+t.title:(t.heard?'Continue interview · ':'Interview · ')+t.title,()=>openInterview(t.id)])
 if(v.id===6)options.unshift(['Repair windshield',()=>{repair();fx('find');speech(v.host,'New windshield fitted. You’re good to go.')}])
 if(v.id===8)options.unshift(['Play broadcast',()=>tune()])
 speech(v.host+' · '+v.name,v.story,options);return
 }
 const items=catalog.filter(c=>c.v===v&&c.k===r.k)
 speech(v.name+' · '+v.stations[r.k],'Select a find to record it in your journal. '+items.filter(c=>collected(c.id)).length+' of '+items.length+' recorded.',items.map(c=>[(collected(c.id)?'✓ ':'+ ')+c.name,()=>{
 if(!collected(c.id)){localStorage['quay.find.'+c.id]='1';extra+=5;sessionStorage['bonus'+room.code]=extra;points();fx('find')}
 visit(kind,r)
 }]).concat([['Open collection',()=>{tab=3;query=v.name;journal()}]]))
}
let tab=0,query='',filter='All',chosen='',boardIndex=0
const escapeText=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
// Room messages are global across acts. Keep one draft per actual room/seat
// instead of losing an unsent previous-act draft on an automatic act change.
// An ID belongs to exactly one text version; retries reuse it until confirmed.
const noteDraftMemory=new Map()
const noteDraftKey=r=>'note-draft:'+r.code+':'+r.seat
const noteIdPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/
function storeNoteDraft(r,draft){
 const key=noteDraftKey(r);noteDraftMemory.set(key,{...draft})
 try{sessionStorage[key]=JSON.stringify(draft)}catch{}
}
function readNoteDraft(r){
 const key=noteDraftKey(r)
 if(noteDraftMemory.has(key))return {...noteDraftMemory.get(key)}
 try{
 const raw=sessionStorage[key]
 if(raw!=null){
 const item=JSON.parse(raw)
 if(item&&typeof item.text==='string'&&item.text.length<=500&&(!item.id||typeof item.id==='string'&&noteIdPattern.test(item.id))){
 const valid={text:item.text,id:item.id||null,legacy:[1,2,3,4].some(n=>item.legacy==='book'+r.code+'-'+n+'draft')?item.legacy:null};noteDraftMemory.set(key,valid);return {...valid}
 }
 }
 // Recover the most recent previous per-act draft only if no global draft
 // has been established. Don't destroy older data or infer a sent status.
 const ownerKey='note-legacy-seat:'+r.code,legacySeat=sessionStorage[ownerKey]
 if(legacySeat==null||legacySeat===String(r.seat)){
 for(let act=r.pages.length;act>=1;act--){
 const legacy='book'+r.code+'-'+act+'draft',text=sessionStorage[legacy]
 if(typeof text==='string'&&text.trim()){
 // The old tab draft had no seat field. Claim it once for the
 // currently restored seat, never import it into another seat.
 sessionStorage[ownerKey]=String(r.seat)
 const item={text:text.slice(0,500),id:null,legacy};storeNoteDraft(r,item);return {...item}
 }
 }
 }
 }catch{}
 const empty={text:'',id:null,legacy:null};storeNoteDraft(r,empty);return {...empty}
}
function editNoteDraft(r,text){
 const before=readNoteDraft(r),next=String(text).slice(0,500)
 if(before.text===next)return before
 const item={text:next,id:null,legacy:before.legacy};storeNoteDraft(r,item);return {...item}
}
function prepareNoteDraft(r,text){
 const item=editNoteDraft(r,text)
 if(!item.text.trim())return null
 if(!item.id){item.id=crypto.randomUUID();storeNoteDraft(r,item)}
 return {...item}
}
function confirmedNoteReceipt(payload,id){
 return typeof id==='string'&&noteIdPattern.test(id)&&payload?.type==='room'&&payload.noteReceipt?.id===id&&payload.noteReceipt.accepted===true
}
function clearConfirmedNote(r,sent){
 const now=readNoteDraft(r)
 if(now.id!==sent.id||now.text!==sent.text)return false
 const legacy=now.legacy
 if(legacy)try{if(sessionStorage[legacy]===sent.text)sessionStorage.removeItem(legacy)}catch{}
 storeNoteDraft(r,{text:'',id:null,legacy:null})
 return true
}
function notes(){if($('messages'))$('messages').textContent=room.notes.join('\n')||'No case notes yet.'}
function journal(){
 const r=room,a=current(),key='book'+r.code+'-'+r.pages.length,done=a.spots.filter(s=>s.found).length
 let data={pins:[],checked:[],links:[],ranks:{}}
 try{const saved=JSON.parse(sessionStorage[key]||'null');if(saved&&Array.isArray(saved.pins)&&Array.isArray(saved.checked)&&Array.isArray(saved.links)&&saved.ranks&&typeof saved.ranks==='object')data=saved}catch{}
 const save=()=>{try{sessionStorage[key]=JSON.stringify(data)}catch{tell('Journal changes could not be saved in this browser.')}}
 const sections=['Brief','Evidence','Board','Collection','Notes','History']
 if(boardIndex!==r.pages.length){boardIndex=r.pages.length;chosen='';query='';filter='All'}
 const go=i=>{if($('bookbody'))$('bookbody').scrollTop=0;tab=i;query='';filter='All';fx('paper');journal()}
 const buttons=[]
 function btn(name,fn,style=''){
 const id='jb'+buttons.length;buttons.push([id,fn])
 return '<button class="'+style+'" id="'+id+'">'+escapeText(name)+'</button>'
 }
 const spot=s=>place(r.id,s.id)
 function destination(id){
 const d=mapData(),[x,z]=d.houses[Math.floor(id/4)]
 panel.close();travel(x,z+4.2)
 }
 function toggle(arr,v){const i=arr.indexOf(v);if(i<0)arr.push(v);else arr.splice(i,1);save();journal()}
 function witnessCards(page,interactive=false){
 const topics=Array.isArray(page.interviews)?page.interviews:[],shared=Array.isArray(page.corroborated)?page.corroborated:[]
 if(!topics.length&&!shared.length)return ''
 return '<section class="witness-list"><h3>Witness statements</h3><p>Recollections are claims until checked against evidence.</p><div class="cards">'+topics.map(t=>{
 const venue=venues.find(v=>v.id===t.venue),status=t.challenged?'Corroborated':t.heard?'Statement heard':'Not interviewed'
 return '<article class="record '+(t.challenged?'got':'')+'"><small>'+escapeText(status)+'</small><h3>'+escapeText(t.host+' · '+t.title)+'</h3><p>'+escapeText(venue?.name||'Town witness')+'</p>'+
 (t.heard&&t.claim?'<p class="statement">'+escapeText(t.claim)+'</p>':'')+
 (t.challenged&&t.correction?'<p class="correction">'+escapeText(t.correction)+'</p>':'')+
 (interactive&&t.active&&!t.challenged&&typeof openInterview==='function'?btn(t.heard?'Review / present evidence':'Visit witness',()=>openInterview(t.id)):'')+'</article>'
 }).join('')+shared.map(t=>'<article class="record got"><small>Partner verified</small><h3>'+escapeText(t.title)+'</h3><p>Your partner checked this statement using their own case file. Ask them about it in Case notes.</p></article>').join('')+'</div></section>'
 }
 let page=''
 if(tab===0){
 page='<small>Act '+r.pages.length+' of 4 · '+escapeText(r.role)+'</small><h2>'+escapeText(a.name)+'</h2>'
 const lead=a.spots.find(s=>!s.found)
 page+='<section class="next-lead"><small>Investigation objective</small><h3>'+escapeText(a.answers?'Theory confirmed':lead?'Find your next piece of evidence':!r.solo&&!r.online?'Invite your partner':r.otherLeft?'Compare your case files':'Build your theory')+'</h3>'
 page+=lead?'<p>'+escapeText(spot(lead))+'</p><div class="tools">'+btn('Travel to lead',()=>destination(lead.id),'hot')+btn('Start investigating',()=>panel.close())+'</div>':a.answers?'<p>'+escapeText(a.reveal)+'</p>'+btn('See resolution',result,'hot'):!r.solo&&!r.online?'<p>Your partner receives a different set of case files. Share the code; you can keep searching separately.</p>'+btn('Copy room code',()=>$('code').click()):r.otherLeft?'<p>Your partner has '+r.otherLeft+' evidence locations left. Share deductions using your own file.</p>'+btn('Case notes',()=>go(4)):btn('Open deduction',deduce,'hot')
 page+='</section><p class="scene-text">'+escapeText(a.scene)+'</p>'+witnessCards(a,true)+'<h3>Deduction rules</h3><div class="rule">'+escapeText(a.rules)+'</div><h3>People of interest</h3><div class="tools">'+r.cast.map(x=>btn(x,()=>{tab=1;filter='All';query=x;journal()})).join('')+'</div>'
 page+='<details><summary>Side challenge</summary><p>'+escapeText(a.fun)+'</p></details>'+a.hints.map((x,i)=>'<p><b>Hint '+(i+1)+'</b> '+escapeText(x)+'</p>').join('')
 if(!a.answers&&a.hints.length<3)page+=btn('Reveal hint · costs 15 completion points',()=>send('hint',{count:a.hints.length}))
 }
 if(tab===1||tab===3){
 const clues=tab===1
 const options=clues?['All','Found','Missing','Pinned','Reviewed']:['All','Recorded','Missing']
 if(!options.includes(filter))filter='All'
 page='<div class="tools"><input id="searchbook" type="search" placeholder="Search '+(clues?'evidence or names':'items or venues')+'" value="'+escapeText(query)+'">'+options.map(f=>btn(f,()=>{filter=f;journal()},filter===f?'active':'')).join('')+'</div><div id="matches"></div><div class="cards">'
 const list=clues?[...a.spots].sort((s,t)=>Number(data.pins.includes(t.id))-Number(data.pins.includes(s.id))):catalog
 for(const s of list){
 const found=clues?s.found:collected(s.id),pin=data.pins.includes(s.id),read=data.checked.includes(s.id)
 if((filter==='Found'||filter==='Recorded')&&!found||filter==='Missing'&&found||filter==='Pinned'&&!pin||filter==='Reviewed'&&!read)continue
 const searchText=clues?[spot(s),...(found?s.lines:[])].join(' '):[s.name,s.v.name,s.v.stations[s.k]].join(' ')
 page+='<article class="record '+(found?'got':'')+'" data-search="'+escapeText(searchText)+'"><small>'+(found?'✓ ': '○ ')+escapeText(clues?spot(s):s.v.name+' · '+s.v.stations[s.k])+'</small>'
 if(clues){
 page+='<p>'+(found?s.lines.join('<br>'):'Search this location')+'</p><div class="tools">'+btn(pin?'Unpin':'Pin',()=>toggle(data.pins,s.id))+(found?btn(read?'Reviewed ✓':'Mark reviewed',()=>toggle(data.checked,s.id))+btn('Link',()=>{chosen=String(s.id);go(2)}):btn('Travel',()=>destination(s.id)))+'</div>'
 }else page+='<h3>'+s.name+'</h3>'+btn('Visit',()=>{panel.close();travel(s.v.x,s.v.z+4.26)})
 page+='</article>'
 }
 page+='</div>'
 }
 if(tab===2){
 const found=a.spots.filter(s=>s.found)
 page='<h3>Connections</h3><p>Select two pieces of evidence to link them. Select a connection to remove it.</p><div class="tools">'
 for(const s of found)page+=btn(spot(s),()=>{
 if(chosen&&chosen!==String(s.id)){const pair=[Number(chosen),s.id].sort((a,b)=>a-b).join('-');if(!data.links.includes(pair))data.links.push(pair);chosen='';save()}else chosen=chosen?'':String(s.id)
 journal()},String(s.id)===chosen?'active':'')
 page+='</div>'
 if(!found.length)page+=btn('Find your first clue',()=>go(1))
 if(chosen)page+='<p>'+found.find(s=>s.id===+chosen)?.lines.join(' ')+'</p>'
 for(const pair of data.links){
 const duo=pair.split('-').map(id=>found.find(s=>s.id===+id))
 if(duo.every(Boolean))page+='<article class="link">'+btn(duo.map(spot).join(' ↔ ')+' ×',()=>toggle(data.links,pair))+'<p>'+duo.map(s=>s.lines.join(' ')).join('<br>')+'</p></article>'
 }
 page+=witnessCards(a,true)
 page+='<h3>Suspect tracker</h3><p>Tap a name to cycle Open → Suspect → Cleared. These are your notes, not verified outcomes.</p><div class="tools">'+r.cast.map(x=>btn(x+' · '+['Open','Suspect','Cleared'][data.ranks[x]||0],()=>{data.ranks[x]=((data.ranks[x]||0)+1)%3;save();journal()},data.ranks[x]===1?'active':'')).join('')+'</div>'
 }
 if(tab===4)page='<h3>Private scratchpad</h3><textarea id="pad" rows="5" placeholder="Write a timeline or a theory…"></textarea><small id="saved">Saved in this browser</small><h3>Case notes</h3><p id="messages"></p><form id="post"><input required maxlength="500" aria-label="Note" placeholder="Share a deduction"><button>Post note</button></form>'
 if(tab===5)page='<h3>Case timeline</h3><p>Earlier acts and confirmed deductions stay here when a new act opens.</p>'+r.pages.map((p,i)=>'<details class="timeline" '+(i===r.pages.length-1?'open':'')+'><summary><span>Act '+(i+1)+'</span> '+escapeText(p.name)+(p.answers?' · Confirmed':' · Active')+'</summary><p class="scene-text">'+escapeText(p.scene)+'</p><p>'+p.spots.filter(s=>s.found).flatMap(s=>s.lines).map(escapeText).join('<br>')+'</p><p class="rule">'+escapeText(p.proof||'Investigation active')+'</p>'+witnessCards(p,false)+'</details>').join('')+'<h3>The missing bell</h3>'+Object.entries(districts).map(([id,t])=>'<p>'+(JSON.parse(sessionStorage['bell'+r.code]||'[]').includes(+id)?'✓ '+t.join(' — '):'○ Interview a resident at '+t[0])+'</p>').join('')
 const scroll=mode==='journal'&&$('bookbody')?$('bookbody').scrollTop:0
 show('journal','<section class="book"><header class="bookhead"><div><small>Lantern Quay / Case 0'+(r.id+1)+'</small><h2>'+r.title+'</h2></div><div>'+done+'/'+a.spots.length+' clues · '+(r.points+extra)+' pts<br><progress max="'+a.spots.length+'" value="'+done+'"></progress></div></header><div class="tabs">'+sections.map((x,i)=>btn(x+(i===3?' '+catalog.filter(c=>collected(c.id)).length+'/100':''),()=>go(i),i===tab?'active':'')).join('')+'</div><div id="bookbody">'+page+'</div><footer>'+btn('Map',map)+btn('‹',()=>go((tab+5)%6))+btn('›',()=>go((tab+1)%6))+btn(a.answers?'Resolution':'Deduce',deduce,'hot')+'</footer></section>')
 for(const [id,fn] of buttons)$(id).onclick=fn
 if($('searchbook')){
 const input=$('searchbook')
 input.oninput=()=>{query=input.value;let count=0;for(const card of document.querySelectorAll('.record')){card.hidden=!(card.getAttribute('data-search')||'').toLowerCase().includes(query.trim().toLowerCase());if(!card.hidden)count++}
 $('matches').textContent=count?count+(count===1?' result':' results'):'No matching entries. Clear the search or change filters.'}
 input.oninput()
 }
 $('bookbody').scrollTop=scroll
 if($('pad')){
 const pad=$('pad'),draft=$('post').querySelector('input'),prefix=r.code+'-'+r.pages.length
 pad.value=sessionStorage[prefix+'0']||'';pad.oninput=()=>{sessionStorage[prefix+'0']=pad.value;$('saved').textContent='Saved · '+pad.value.length+' characters'}
 const scope=r
 draft.value=readNoteDraft(scope).text
 draft.oninput=()=>editNoteDraft(scope,draft.value)
 $('post').onsubmit=async e=>{
 e.preventDefault();if(room.code!==scope.code||room.seat!==scope.seat)return
 let sent
 try{sent=prepareNoteDraft(scope,draft.value)}catch{$('error').textContent='Could not prepare the note. Your draft is still here.';return}
 if(!sent)return
 const submit=$('post').querySelector('button');submit.disabled=true
 const ok=await send('note',{text:sent.text.trim(),noteId:sent.id,index:scope.pages.length-1})
 if(ok&&clearConfirmedNote(scope,sent)){
 if(room.code===scope.code&&room.seat===scope.seat&&$('post')){
 const input=$('post').querySelector('input')
 if(input.value===sent.text)input.value=''
 }
 }else if(!ok&&room.code===scope.code&&room.seat===scope.seat&&$('post'))$('error').textContent='Note is not confirmed yet. Your draft is kept; retry will not duplicate it.'
 if(submit.isConnected)submit.disabled=false
 }
 notes()
 }
}
$('journal').onclick=()=>{fx('paper');journal()}
start(send,inspect,interact)
const resume=safeResume(sessionStorage.quay)
if(resume)send('join',resume);else{if(sessionStorage.quay)storageNotice('Saved case pointer is damaged. Data was not erased.');send('menu')}
setInterval(paintMiniMap,400)
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{/* local save still works online */})

const graphics=lighting()
const pref=graphics.opts
const syncLight=()=>{
 for(const b of document.querySelectorAll('[data-tier]'))b.setAttribute('aria-pressed',String(pref.mode===b.getAttribute('data-tier')))
 for(const k of ['ao','sss']){
 $(k).disabled=pref.mode==='off'
 $(k).value=Math.round(pref[k]*100);$(k+'Pct').textContent=$(k).value+'%'
 }
 $('path').textContent=pref.failed?'Basic lighting · shader unavailable':graphics.backend+' · '+(pref.mode==='off'?'Basic lighting':pref.mode==='high'?'High quality':'Balanced')
 $('compare').disabled=pref.mode==='off'
}
$('light').onclick=()=>{
 show('graphics',`<small id="path"></small><h2>Lighting</h2>
 <div class="tiers"><button data-tier="off">Off</button><button data-tier="balanced">Balanced</button><button data-tier="high">High</button></div>
 <label for="ao">Ambient occlusion <output id="aoPct"></output></label>
 <input type="range" min="0" max="140" step="2" id="ao">
 <label for="sss">Subsurface scattering <output id="sssPct"></output></label>
 <input type="range" min="0" max="140" step="2" id="sss">
 <div class="tiers"><button id="compare">Hold to compare</button><button id="resetGfx">Reset</button></div>`)
 for(const b of document.querySelectorAll<HTMLButtonElement>('[data-tier]'))b.onclick=()=>{graphics.change({mode:b.dataset.tier});syncLight()}
 for(const k of ['ao','sss']){
 $(k).oninput=()=>{$(k+'Pct').textContent=$(k).value+'%';if(graphics.backend==='WebGL 2')graphics.change({[k]:Number($(k).value)/100})}
 $(k).onchange=()=>{graphics.change({[k]:Number($(k).value)/100});syncLight()}
 }
 $('resetGfx').onclick=()=>{graphics.change({mode:'balanced',ao:.94,sss:1});syncLight()}
 const compare=$('compare')
 const toggle=flag=>{if(pref.compare!==flag)graphics.change({compare:flag});compare.textContent=flag?'Original lighting':'Hold to compare'}
 compare.onpointerdown=e=>{compare.setPointerCapture(e.pointerId);toggle(true)}
 compare.onlostpointercapture=compare.onblur=()=>toggle(false)
 compare.onkeydown=e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();toggle(true)}}
 compare.onkeyup=()=>toggle(false)
 syncLight()
}
panel.addEventListener('close',()=>{if(pref.compare)graphics.change({compare:false})})
