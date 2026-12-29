import {studio} from './studio.js'
import {customers,fresh,next,fish,medals,shop,value,demand,capacity,force,lineLimit,shoals,shoal} from './career-rules.mjs'

const slot='afterhours.career.v1'
const byId=id=>document.getElementById(id)
const escape=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
function load(){
 try{
  const v=JSON.parse(localStorage.getItem(slot))
  if(v?.s?.gear&&/^[a-f0-9]{64}$/.test(v.token)&&Array.isArray(v.pending))return v
 }catch{}
 const token=Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('')
 return {token,s:fresh(),rev:0,pending:[]}
}
async function request(data){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),9000)
 try{
  const res=await fetch('/api/career',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data),signal:controller.signal,cache:'no-store'})
  if(!res.ok)throw Error()
  const v=await res.json()
  if(!v.missing&&(!v.profile?.gear||!Number.isInteger(v.revision)))throw Error()
  return v
 }finally{clearTimeout(timer)}
}
export function careerDesk({show,panel,travel,mapData,fx,dress,tell,courier,setWaypoint,townTime,testRide,solo,watch}){
 let data=load(),s=data.s,started=false,busy=false,online=false,stored=true,tab='Quay',zone=0,tip='',conflict=null,backup=false
 const active=()=>panel.open&&panel.classList.contains('career')
 const status=()=>!stored?'Storage unavailable':conflict?'Cloud conflict':busy?'Saving…':online&&!data.pending.length?'Neon · saved':'Local save · sync pending'
 function save(){
  try{localStorage.setItem(slot,JSON.stringify(data));stored=true}catch{stored=false}
 }
 function badge(){if(active()&&byId('career-status'))byId('career-status').textContent=status()}
 function delivery(){
  const dest=s.parcel&&customers[s.parcel.to]
  return dest?{label:dest[0],x:dest[1],z:dest[2]}:null
 }
 function linkParcel(){
  courier(delivery(),()=>{change('return');tell('Fast travel · order cancelled, fish returned')})
 }
 function change(op,arg=null){
  if(conflict){tip='Choose a save in Records first.';if(active())render();return}
  const copy=structuredClone(s)
  try{next(copy,op,arg)}catch(e){tip=e.message;if(active())render();return}
  s=data.s=copy;data.pending.push([op,arg]);save()
  if(['pack','return','deliver'].includes(op)){
   linkParcel()
   if(op==='pack'){setWaypoint(delivery());panel.close();tell('Order pinned · walk or drive to '+delivery().label)}
  }
  if(op==='buy'||op==='equip')dress(s.gear)
  if(op!=='case')fx(op==='sell'||op==='all'||op==='buy'||op==='cast'?'find':'paper')
  else tell('Case closed · +150 crowns at the market')
  tip='';if(active())render();void sync()
 }
 async function sync(){
  if(busy||conflict)return
  busy=true;badge()
  const batch=data.pending.slice(0,data.sending||64),rev=data.rev
  if(batch.length&&!data.sending){data.sending=batch.length;data.receipt=crypto.randomUUID();save()}
  try{
   const v=await request({token:data.token,rev,actions:batch,receipt:data.receipt})
   online=true
   if(v.revision!==rev+batch.length||v.invalid||batch.length&&v.profile.last!==data.receipt){
    if(data.pending.length){conflict=v}
    else{s=data.s=v.profile;data.rev=v.revision;dress(s.gear);linkParcel()}
    if(active())render()
   }else{
    data.sending=0;data.receipt=null;data.rev=v.revision;data.pending.splice(0,batch.length)
    if(!data.pending.length&&!batch.length&&v.revision>0){
     s=data.s=v.profile;dress(s.gear);linkParcel();if(active())render()
    }
   }
   save()
  }catch{online=false}
  finally{busy=false;badge()}
  if(online&&!conflict&&data.pending.length)void sync()
 }
 window.addEventListener('online',()=>{if(started)void sync()})
 setInterval(()=>{if(started&&(!online||data.pending.length))void sync()},30000)
 function update(r){
  if(!started){started=true;save();dress(s.gear);linkParcel();void sync()}
  const closed=r.story?r.story.closed:r.pages.length===4&&r.pages.at(-1)?.answers
  if(closed&&!s.solved.includes(r.id)&&!conflict)change('case',r.id)
 }
 const money=n=>n+' cr'
 const tabs=['Quay','Fish','Market','Garage','Tailor','Home','Records']
 const market={x:64,z:30.65}
 let actions=[],preview=''
 const stage='<div id="cq-stage"><canvas width="720" height="300" style="width:100%;max-height:240px;object-fit:contain"></canvas></div>'
 function gallery(id){
  return card(shop[id][0],stage+row(btn('Reset preview',()=>{preview='';render()})))
 }
 function btn(text,fn,disabled=false,cls=''){
  const id=actions.push(fn)-1
  return '<button class="'+cls+'" id="cq-'+id+'" '+(disabled?'disabled':'')+'>'+escape(text)+'</button>'
 }
 const card=(name,body)=>'<article><h3>'+name+'</h3>'+body+'</article>'
 const row=body=>'<div class="cq-row">'+body+'</div>'
 const grid=body=>'<div class="cq-grid">'+body+'</div>'
 const go=t=>()=>{tab=t;tip='';backup=false;render()}
 const near=p=>{const d=mapData();return d.area===-1&&!d.ride&&Math.hypot(d.p.x-p.x,d.p.z-p.z)<4}
 function trip(p,t){
  if(mapData().ride){tip='Park your vehicle first.';render();return}
  if(!near(p)&&!travel(p.x,p.z)){tip='The landing is blocked. Try approaching on foot.';render();return}
  if(t==='Fish')zone=shoal(p.k)
  go(t)()
 }
 function shores(){
  const d=mapData()
  return d.parks.map(p=>({...p,z:p.z+5.84})).sort((a,b)=>Math.hypot(d.p.x-a.x,d.p.z-a.z)-Math.hypot(d.p.x-b.x,d.p.z-b.z))
 }
 function atlas(){
  return [market,...shoals.map((_,i)=>shores().find(p=>shoal(p.k)===i))].filter(Boolean).map((p,i)=>({...p,id:'career-'+i,label:i?shoals[i-1][0]+' · Fishing':'Quay Market',kind:'venue',detail:i?'Fishing pier · Cast on foot':'Sell catches · Tackle and lures'}))
 }
 function pierButtons(){
  return shoals.map(([name,...ids],i)=>{
   const p=shores().find(v=>shoal(v.k)===i)
   return p?card(name,'<p>'+ids.map(v=>fish[v][0]).join(' · ')+'</p>'+btn(near(p)?'Start fishing':'Travel to pier',()=>trip(p,'Fish'))):''
  }).join('')
 }
 function water(){
  const r=s.round,px=r?155+r.left*29:380,y=r?100+r.tension*3:97
  return '<svg viewBox="0 0 600 155" role="img" aria-label="Fishing rod and float on the quay" class="cq-water"><rect width="600" height="155" fill="#e8c48c"/><circle cx="475" cy="50" r="31" fill="#ffe7ac"/><path fill="#809184" d="M0 64L65 28 126 53 200 17 298 60 370 29 500 73 572 32 600 48V89H0Z"/><path fill="#365659" d="M0 70L86 52 155 73 239 48 357 70 420 58 509 76 600 54V93H0Z"/><rect y="80" width="600" height="75" fill="#447478"/><path stroke="#9bb5a1" stroke-width="2" d="M0 96h83m49 19h50m40 18h71m200-25h47M62 141h93m180-25h55m42 24h80M258 94h70"/><path stroke="#f0cf91" stroke-width="3" d="M447 86h53m-42 6h34m-48 9h43m-25 18h55"/><path stroke="#40312a" stroke-width="7" fill="none" d="M-8 150 Q115 '+(r?4+r.tension*2:35)+' 200 '+(r?28+r.tension*3:24)+'"/><path stroke="#f4e5bb" fill="none" d="M200 '+(r?28+r.tension*3:24)+' Q'+px+' 32 '+px+' '+y+'"/><g transform="translate('+px+' '+y+')"><ellipse rx="22" ry="4" fill="none" stroke="#e5dfb6"/><g class="cq-bob"><path stroke="#392822" stroke-width="2" d="M0 -18V1"/><ellipse cy="-6" rx="5" ry="8" fill="#fff4cb"/><path d="M-5-6Q0-22 5-6Z" fill="#a53726"/></g></g></svg>'
 }
 function fishing(){
  const r=s.round,at=shores().find(near)
  if(!at||r&&shoal(at.k)!==r.zone)return '<p>Visit a pier on foot to fish.'+(r?' Return to '+shoals[r.zone][0]+' to finish your cast.':'')+'</p>'+grid(pierButtons())
  zone=shoal(at.k)
  const limit=lineLimit(s)
  let body=water()+'<h3>'+shoals[zone][0]+' · '+shop[s.gear.rod][0]+'</h3>'
  if(r?.live)return '<div id="cq-stage"><canvas width="720" height="300" style="width:100%;max-height:235px;object-fit:contain"></canvas><output aria-live="off"></output><meter min="0" max="1" high=".8" value=".24" style="display:block;width:100%;height:22px"></meter><button type="button" class="hot" style="touch-action:none;user-select:none;width:100%">Hold to reel · Space</button></div><p>Reach 100% in ten seconds without snapping the line. Release in short bursts to lower tension.</p>'+btn('Cut line',()=>change('cut'))
  if(r){
   body+='<div class="cq-meter"><span>Line tension '+r.tension+' / '+limit+'</span><progress value="'+r.tension+'" max="'+limit+'"></progress><span>Distance '+r.left+' m</span><progress value="'+r.left+'" max="10"></progress></div><p><b>Pull +'+force(r)+'</b> · '+(12-r.step)+' moves left'+(s.owned.includes('sonar')?' · '+fish[r.id][0]+' · next pull +'+force({...r,step:r.step+1}):'')+'</p><p>Land the fish before the line breaks. Ease off to drop tension.</p>'
   body+=row(btn('Reel 2 m · +'+force(r),()=>change('reel'),false,'hot')+btn('Pull 4 m · +'+(force(r)+2),()=>change('pump'))+btn('Ease off · −5',()=>change('ease'))+btn('Cut line',()=>change('cut')))
  }else{
   body+='<p>Free casts use bread. A bright lure draws the two rarest local fish. Use a lure on every fourth cast for a gilded tench.</p>'
   body+=row(btn('Live cast',()=>change('angle',zone),false,'hot')+btn('Live lure · '+s.bait,()=>change('angle',zone+3),!s.bait)+btn('Step mode',()=>change('cast',zone))+btn('Step lure · '+s.bait,()=>change('cast',zone+3),!s.bait)+btn('Other ponds',go('Quay')))+'<p>Cast '+(s.attempts+1)+' · '+s.streak+' catches in a row · next charm in '+(5-s.catches%5)+'</p>'
  }
  return body+bag(false)+btn('Investigate the pond blackout',watch)
 }
 function bag(selling){
  return '<h3>Creel · '+s.bag.length+' / '+capacity(s)+'</h3>'+(s.bag.length?
   row(selling?btn('Sell all · '+money(s.bag.reduce((a,f)=>a+value(s,f),0)),()=>change('all'),false,'hot'):btn('Visit fishmonger',()=>trip(market,'Market')))+
   s.bag.slice().reverse().map(f=>'<div class="cq-line"><span>'+fish[f.id][0]+' · '+f.cm+' cm</span>'+(selling?btn('Sell · '+money(value(s,f)),()=>change('sell',f.tag)):btn('Release · +1 lure',()=>change('release',f.tag)))+'</div>').join(''):'<p>Empty. Try a line at the nearest pier.</p>')
 }
 const details={
 cane:'8 tension',flex:'10 tension',pro:'12 tension',satchel:'Carry 16 fish',sonar:'See species and next pull',
 sedan:'Balanced patrol car · roof lights',estate:'Steady wagon · wide turns',coupe:'Quick acceleration · sport steering',tour:'Twin panniers and rear rack',racer:'Fast sprint · nimble steering',moto:'Factory trim',
 pearl:'Both vehicles',ink:'Both vehicles',brass:'Original vehicle colours'
 }
 function counter(slots){
  return slots.map(slot=>'<h3>'+({wall:'Wall colour',cover:'Bedding',display:'Shelf',car:'Cars',bike:'Motorcycles',trim:'Respray',coat:'Coats',eyes:'Eyewear',scarf:'Scarves',kit:'Equipment',rod:'Rods'})[slot]+'</h3>'+grid(Object.entries(shop).filter(([,v])=>v[1]===slot).map(([id,[name,,cost,rank,color]])=>{
   const own=!cost||s.owned.includes(id),on=s.gear[slot]===id||own&&slot==='kit',locked=s.solved.length<rank
   const label=on?'In use':own?'Equip':locked?'Solve '+rank+' case'+(rank>1?'s':''):'Buy · '+money(cost)
   return card((color?'<i style="background:'+color+'"></i>':'')+name,'<p>'+(details[id]||'Detective collection')+'</p>'+btn(label,()=>change(own?'equip':'buy',id),on||!own&&(locked||s.coins<cost)||mapData().demo||!!mapData().ride&&['car','bike','trim'].includes(slot),on?'selected':'')+
   (['coat','eyes','scarf','car','bike'].includes(slot)?btn('Preview',()=>{preview=id;render();byId('cq-stage')?.scrollIntoView({block:'nearest'})}):'')+
   (['car','bike'].includes(slot)&&solo()?btn('Test ride',()=>{if(testRide(id))panel.close();else{tip='Park first and finish active deliveries.';render()}}):''))
  }).join(''))).join('')
 }
 function records(){
  return '<p>One payment of 150 crowns per solved investigation. Unlock specialist gear after one case and collector pieces after two.</p>'+
   card('Career save','<p>One private save per browser profile, shared across investigations. Keep the transfer code private. Anyone with it can play this career. Case files stay in their original rooms.</p>'+
   row(btn('Sync now',()=>void sync())+btn(backup?'Hide code':'Show transfer code',()=>{backup=!backup;render()}))+
   (backup?'<input readonly aria-label="Private transfer code" value="'+data.token+'">':'')+
   '<details><summary>Continue a saved career</summary><p>Save your current code first. Switching leaves its cloud copy intact.</p><input id="cq-code" type="password" autocomplete="off" placeholder="Private transfer code" maxlength="64">'+btn('Switch career',restore)+'</details>'+
   (conflict?'<p>A different revision is in the cloud. Loading it discards unsynced local moves.</p>'+btn('Load cloud version',()=>{s=data.s=conflict.profile;data.rev=conflict.revision;data.pending=[];data.sending=0;data.receipt=null;conflict=null;save();dress(s.gear);linkParcel();render()}):''))+
   '<h3>Field guide · '+Object.keys(s.records).length+' / 8</h3>'+grid(fish.map(([name,price],i)=>card(name,'<p>'+(s.records[i]?s.records[i]+' cm record':'Unrecorded')+' · from '+money(value(s,{id:i,cm:fish[i][2]}))+'</p>')).join(''))+
   '<h3>Honours · '+s.prizes.length+' / '+medals.length+'</h3>'+
   medals.map(([name,,n],i)=>'<div class="cq-line"><span>'+(s.prizes.includes(name)?'✓ ':'')+name+' · '+['Catch one fish','Release three fish','Find five species','Land three in a row','Close three cases','Own the estate and tourer','Find all eight species'][i]+'</span><b>'+money(n)+'</b></div>').join('')
 }
 async function restore(){
  const token=byId('cq-code').value.trim()
  if(busy||data.pending.length||!/^[a-f0-9]{64}$/.test(token)){tip='Wait for sync and enter a valid code.';render();return}
  busy=true;badge()
  try{
   const v=await request({token,restore:true,rev:0,actions:[]})
   if(v.missing||data.pending.length)throw Error()
   data={token,rev:v.revision,s:v.profile,pending:[]};s=data.s;backup=false;online=true;conflict=null;tip='Career loaded.';save();dress(s.gear)
  }catch{tip='Could not load that career. Check your connection and code.'}
  finally{busy=false;if(active())render()}
 }
 function order(){
  const d=delivery()
  if(d)return card('Cold box · '+d.label,'<p>Deliver '+fish[s.parcel.item.id][0]+' outside the entrance on foot for '+money(s.parcel.fee)+'. Fast travel cancels this order.</p>'+row(near(d)?btn('Hand over order',()=>change('deliver'),false,'hot'):btn('Pin delivery',()=>{setWaypoint(d);panel.close()}) )+btn('Return fish to creel',()=>change('return')))
  return ''
 }
 function content(){
  if(tab==='Fish')return fishing()
  if(tab==='Market')return near(market)?'<p>Today’s order · <b>'+fish[demand(s)][0]+'</b> earns 10 extra crowns each. The order changes when filled.</p>'+(!s.parcel&&s.bag.length?card('Courier · '+customers[s.deliveries%3][0],'<p>Take your oldest catch by road for its current value plus 50 crowns. Fast travel cancels the order.</p>'+btn('Pack '+fish[s.bag[0].id][0]+' & pin route',()=>change('pack'))):'')+bag(true)+row(btn('Buy 3 lures · 12 cr',()=>change('bait'),s.coins<12))+counter(['rod','kit']):
   card('Quay Market','<p>Meet the fishmonger under the striped awning. Bring '+fish[demand(s)][0]+' for an extra 10 crowns each.</p>'+btn('Travel to market',()=>trip(market,'Market'),false,'hot'))
  if(tab==='Home')return '<p>Furnish your apartment. Enter Home on the quay to see your changes.</p>'+btn('Travel home',()=>{if(travel(0,22))panel.close()})+counter(['wall','cover','display'])
  if(tab==='Garage')return gallery(preview&&['car','bike'].includes(shop[preview][1])?preview:s.gear.car)+ '<p>Choose your active car and bike. New models replace your ride at its current parking spot. Fleet changes are personal.</p>'+counter(['car','bike','trim'])
  if(tab==='Tailor')return gallery(preview&&['coat','scarf','eyes'].includes(shop[preview][1])?preview:s.gear.coat)+ '<p>Mix and match your outfit. Check your look on foot in third-person view.</p>'+counter(['coat','scarf','eyes'])
  if(tab==='Records')return records()
  return '<h3>Pick a fishing spot</h3>'+grid(pierButtons())+card('Quay Market','<p>Wanted · '+fish[demand(s)][0]+' · +10 crowns per fish</p>'+row(btn('Travel to market',()=>trip(market,'Market'),false,'hot')+btn('Browse vehicles',go('Garage'))+btn('Change outfit',go('Tailor'))))+
   '<p>'+s.catches+' fish landed · '+s.releases+' released · '+s.charms+' brass charms · '+s.deliveries+' deliveries · '+s.prizes.length+' honours</p><p>Career crowns follow your detective. Night Watch office coins stay with your shift.</p>'
 }
 function render(){
  const sc=active()?panel.scrollTop:0,old=byId('cq-root')?.dataset.tab
  actions=[]
  const nav=tabs.map(t=>btn(t,go(t),false,tab===t?'selected':'')).join('')
  show('career','<section id="cq-root" data-tab="'+tab+'"><small>Lantern Quay &nbsp; / &nbsp; '+s.solved.length+' cases closed</small><h2>Town life <em>'+money(s.coins)+'</em></h2><div class="cq-tabs">'+nav+'</div><div class="cq-note" role="status">'+escape(tip||s.message)+' <small id="career-status">'+status()+'</small></div>'+order()+content()+'</section>')
  actions.forEach((fn,i)=>{byId('cq-'+i).onclick=fn})
  const vehicle=tab==='Garage',live=tab==='Fish'&&s.round?.live
  const choice=preview&&(vehicle?['car','bike']:['coat','scarf','eyes']).includes(shop[preview][1])?preview:vehicle?s.gear.car:s.gear.coat
  studio(byId('cq-stage'),s,choice,live?log=>change('land',log):null)
  if(old===tab)panel.scrollTop=sc
 }
 function open(t='Quay'){go(t)();if(!online)void sync()}
 return {open,update,atlas}
}
