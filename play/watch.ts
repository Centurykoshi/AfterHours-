import {applyWatch,freshWatch,watchView,nearby,address,sites,jobs,cast,cuts,inks,routes,events,calls,decor,fish,target,eventProblem,puzzle,stamp,caseStatus} from './watch-rules.mjs'

const $=id=>document.getElementById(id)
const labels=['Cases','Breakwater','Crew','Leads','Dispatch','Off duty','Home','Archive']
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const title=(t,line='')=>'<h3>'+esc(t)+'</h3>'+(line?'<p>'+esc(line)+'</p>':'')
const seal=t=>'<small class="nw-seal">'+esc(t)+'</small>'
const card=(t,body,k='')=>'<article class="nw-card '+k+'">'+title(t)+body+'</article>'
const row=body=>'<div class="nw-row">'+body+'</div>'
const note=line=>'<p class="nw-note">'+esc(line)+'</p>'
export function watchDesk({career,get,show,panel,send,fx,mapData,travel,watchScene,setWaypoint,tell,readAloud}){
 let s=freshWatch(),raw=null,key='',page='Cases',pending=false,skew=0,nextCheck=0,lastUpdate=0,buttons=[],focus=-1
 let draft='',sequence=[],frame=0,frequency=880,peek=[],pairs=[],busyPair=false,round=-1,error='',tracked=false,arrival=null
 const track=$('watch-track')
 const active=()=>panel.open&&panel.classList.contains('nightwatch')
 const now=()=>Date.now()+skew
 function position(){const d=mapData();return [d.area,d.p.x,d.p.z,d.facing,d.ride]}
 const at=i=>nearby(position(),i)
 const live=()=>s.file&&!s.file.closed?s.file:null
 function stops(){
  const f=live(),out=[]
  function put(site,label,p,actor=undefined){
   const [,x,z]=sites[site]
   out.push({site,x:x+(actor===undefined?-2:2),z:z+1.3,label,page:p,actor})
  }
  if(f){
   if(!f.ink)put(f.lost?1:jobs[f.job].site,'Examine record','Leads')
   for(let i=0;i<4;i++)put(address(f,i),cast[i][0],'Crew'+i,i)
  }
  if(s.event)put(events[s.event.kind][1],events[s.event.kind][0],'Dispatch')
  const b=s.bw
  if(b?.stage===0){if(b.found.pond==null)put(10,'Inspect relay','Breakwater');if(b.found.stall==null)put(14,'Read till','Breakwater')}
  if([2,3].includes(b?.stage))put(4,'Interview Mira','Breakwater')
  if(b?.stage===5){put(6,'Mail relay','Breakwater');put(5,'Clock relay','Breakwater')}
  if(s.rev){if(b?.stage!==0)put(10,'Pond shelter','Off duty');put(9,'Pairs table','Off duty')}
  return out
 }
 const pins=()=>stops().map((v,i)=>({...v,kind:v.actor===undefined?'lead':'witness',id:'watch-'+i,detail:'Night Watch · '+sites[v.site][0]}))
 function sync(){
  const f=live(),list=stops()
  watchScene({incident:s.event?.kind,key:JSON.stringify(list),stops:list,tail:f?.tail,weather:f?.weather,wear:s.wear,animal:s.adopted,home:!!s.rev},skew)
  paintTrack()
 }
 function update(r){
  const name='afterhours.watch.v1.'+r.code+'.'+r.born
  const first=key!==name
  if(first){
   nextStreet=Date.now()+65000
   skew=0;arrival=null;nextCheck=0;tracked=false;key=name;s=freshWatch();raw=null
   if(r.solo){
    try{raw=JSON.parse(localStorage.getItem(key)||'null')}catch{}
    if(!raw||!Number.isSafeInteger(raw.rev)||!Array.isArray(raw.history))raw=freshWatch()
    s=watchView(raw)
   }
   try{tracked=localStorage[key+'.track']==='on'}catch{}
  }
  if(!r.solo&&r.watchTime)skew=r.watchTime-Date.now()
  if(!first&&(!r.watch||r.watch.rev<=s.rev))return
  if(!r.solo&&r.watch)s=r.watch
  if(first||s.rev)sync()
  if(active()&&!pending)render()
 }
 function toggleTrack(v){
  tracked=v
  try{localStorage[key+'.track']=v?'on':'off'}catch{}
  paintTrack()
 }
 function paintTrack(){
  const f=live(),t=f?.tail
  track.hidden=!get()||(!tracked&&!t)
  if(track.hidden)return
  if(t){
   const p=position(),car=target(t,now()),gap=Math.round(car.x-p[1])
   track.textContent='Coupe →  '+(p[0]!==-1?'Outside':gap+' m')+'   ·   '+t.hits+'/4   ·   Stay 4–15 m behind'
  }else if(arrival)track.textContent='Open · '+arrival.name
  else track.textContent='Night Watch  /  '+(f?jobs[f.job].title:s.event?events[s.event.kind][0]:'Duty desk')
 }
 async function act(op,value='',after=''){
  const r=get()
  if(pending||!r)return
  pending=true;error=''
  const m={op,value:String(value),rev:s.rev}
  const origin=key
  let success=false
  try{
   if(r.solo){
    const copy=structuredClone(raw),result=applyWatch(copy,m,r.seat,position(),Date.now())
    if(result.error)error=result.error
    else{
     localStorage.setItem(key,JSON.stringify(copy))
     raw=copy;s=watchView(raw);sync();success=true
    }
   }else{
    const res=await send('watch',m,true)
    if(key!==origin)return
    success=res?.type==='room'&&res.watchRev>m.rev
    if(!success){
     error=res?.message||'Wait for your position to sync, then try again.'
     if(op!=='track')await send('sync')
    }
   }
  }catch{error='The action could not be saved. Your last confirmed file is safe.'}
  finally{pending=false}
  if(success){
   if(op==='open'){draft='';sequence=[];frame=0;frequency=880;focus=-1;toggleTrack(true)}
   if(op==='dispatch')toggleTrack(true)
   if(op==='street'&&s.event&&!panel.open){tell('Unknown caller · '+events[s.event.kind][0]+' · Night Watch → Dispatch');return}
   if(after)page=after
   if(op==='tail'){arrival=null;panel.close();fx('start');return}
   if(op==='track'){
    if(!live()?.tail){fx(live()?.tailDone?'find':'skid');tell(s.history[0].line)}
    else fx('pin')
    return
   }
   fx(['accuse','final'].includes(op)&&!live()?'solve':['read','respond','auction','route','secure'].includes(op)?'stamp':'paper')
   if(['rapport','press','ask','confront'].includes(op)&&localStorage['quay.autoDialogue']!=='no'){
    const text=(s.history.find(h=>h.at===s.history[0].at&&h.line.startsWith(cast[Number(value)][0]+" · "))||s.history[0]).line.split(' · ').at(-1)
    if(active())render()
    readAloud(text,()=>{},cast[Number(value)][0]);return
   }
  }
  if(active()&&op!=='track')render(!!(success&&after))
 }
 function btn(label,cb,cls='',disabled=false){
  const i=buttons.push(cb)-1
  return '<button id="nw-'+i+'" class="'+cls+'" '+(disabled?'disabled':'')+'>'+esc(label)+'</button>'
 }
 const action=(label,op,value='',after='',cls='')=>btn(label,()=>act(op,value,after),cls)
 function open(which='Cases'){
  if(which.startsWith('Crew')&&which.length===5){focus=+which[4];which='Crew'}
  page=which;error='';arrival=null;sequence=[]
  if(page==='Crew'&&focus<0)focus=0
  render(true)
 }
 function trip(i,destination=page){
  const [name,x,z]=sites[i]
  return row(btn('Travel · '+name,()=>{
   if(mapData().ride){tell('Park first or follow the map pin.');setWaypoint({label:name,x,z});panel.close();return}
   panel.close();setWaypoint({label:name,x,z})
   if(travel(x,z)!==false){
    arrival={name,page:destination};toggleTrack(true);tell('Tap the Night Watch prompt to continue.')
   }
  },'hot')+btn('Pin on map',()=>{setWaypoint({label:name,x,z});panel.close();toggleTrack(true);tell('Pinned · '+name)}))
 }
 function nav(label){return btn(label,()=>open(label),page===label?'active':'')}
 function breakwater(){
  const b=s.bw||{stage:0,found:{},team:0},k=b.stage,duo=!get().solo
  const choose=(label,v)=>action(label,'bw',String(v),'','hot')
  const locate=(i,label,v)=>at(i)?choose(label,v):trip(i)
  const badge=title(k<4?'I  /  Black Water':'II  /  Dead Letters',(duo?'Partner investigation':'Solo investigation')+' · '+['New detail','Field partners','Relay specialists'][b.team])
  const print=(n,tilt=0)=>'<svg viewBox="-45 -50 90 100" width="94" height="104" role="img" aria-label="Ridge break '+['left','top','right'][n]+'"><g fill="none" stroke="#452e26" stroke-width="2.1" transform="rotate('+tilt+')">'+Array.from({length:10},(_,i)=>'<ellipse rx="'+(5+i*3.4)+'" ry="'+(8+i*4)+'" stroke-dasharray="'+(i>3?'14 2':'8 1')+'"/>').join('')+'<path stroke="#eddcb9" stroke-width="7" d="M0 -17V-48" transform="rotate('+((n-1)*75)+')"/></g></svg>'
  let body=''
  if(!k)body=note('A radio relay went dark. Someone dumped it at Lotus Pond.'+(duo?' Split up and collect one exhibit each.':''))+
   card('Lotus Pond',b.found.pond!=null?note('Sealed relay · latent thumbprint'):locate(10,'Lift the print','pond'))+
   card('Quay Market',b.found.stall!=null?note('Power lost at 21:10'):locate(14,'Recover the till log','stall'))
  if(k===1)body=card('Match the lifted print',note('Compare the missing ridge segment with the radio crew cards.')+print(b.prints,10)+row([0,1,2].map(i=>'<div>'+print(i)+choose('Card '+(i+1),i)+'</div>').join('')))
  if(k===2)body=card('Mira Sen · Wave FM',note('“He said my sister would lose her job if I talked.”')+(at(4)?row(choose('Offer protection','listen')+choose('Press for an alibi','push')):trip(4)))
  if(k===3)body=card('Challenge the statement',note(b.kind?'“I cut power at half past nine.”':'“I never handled that relay.”')+(at(4)?row(choose('Present till log · 21:10','log')+choose('Present relay print','print')):trip(4)))
  if(k===4){
   const items=['Power failure · 21:10','Siren · two minutes after departure','Postmaster signs · 21:06','Van leaves · five minutes after blackout']
   body=note('Black Water closed · +25 coins. Mira says the blackout covered a mail theft. Place the events in time order.')+card('Reconstruction',Array.from(b.order,(id,i)=>note((i+1)+' · '+items[+id])).join('')+row(items.map((x,i)=>b.order.includes(String(i))?'':choose(x,i)).join('')))
  }
  if(k===5)body=note('Open both ends of the mail tube.'+(duo?' Each detective must activate one relay within 90 seconds of the other. An expired pair restarts on the next activation.':''))+
   (b.sync?note('First signal · '+b.sync.site+' · '+new Date(b.sync.time).toLocaleTimeString()):'')+card('Clock Museum',locate(5,'Set clock','clock'))+card('Post Office',locate(6,'Open tube','post'))
  if(k===6)body=card('The postmaster’s ledger',note('Publishing exposes the witness list. Sealing protects Mira and her sister. Your choice closes the file for the team.')+row(choose('Publish · 60 coins / −1 rep','press')+choose('Seal · 35 coins / +2 rep','seal')))
  if(k===7)body=card('Two files closed · '+(25+b.award)+' coins',note(b.end==='press'?'The morning edition names every witness. Mira has left town.':'Mira and her sister are safe. The quay hears her voice again at dawn.'))
  return badge+body+(s.history.length?note(s.history[0].line):'')
 }
 function cases(){
  const f=live()
  if(!f){
   const prev=s.file?.solution
   const solved=prev?card('File closed · '+jobs[s.file.job].title,seal('+'+prev.award+' coins')+note(cast[prev.who][0]+' used the '+s.file.ink+' pass with a '+s.file.cut.toLowerCase()+' punch. The order was to '+jobs[s.file.job].methods[prev.motive].toLowerCase()+'. Drop site: '+routes[prev.route]+'.')+note(jobs[s.file.job].trace)+nav('Archive')):''
   return solved+title('Choose an assignment','A separate investigation in your current town. Your original case stays open. Both detectives can work any lead.')+
    '<div class="nw-grid">'+jobs.map((j,i)=>card(j.title,seal(['Surveillance','Signal analysis','Rail timetable','Clock safe'][i])+ '<p>'+j.brief+'</p>'+action(s.fragments[i]?'Replay with new evidence':'Take assignment','open',i,'Leads','hot'))).join('')+'</div>'
  }
  return title(jobs[f.job].title,jobs[f.job].brief)+seal(caseStatus(f))+note('Reading, travel and planning cost no moves. Field work and interviews advance the shift. Secure the original to preserve the bonus.')+
   row(nav('Leads')+nav('Crew')+btn('Open accusation',()=>open('Verdict'),'hot'))+
   card('Shift report',s.history.slice(0,9).map(e=>'<p><b>'+ (get().solo?'Desk':e.seat===get().seat?'You':'Partner')+'</b> · '+esc(e.line)+'</p>').join(''))+
   row(btn(tracked?'Hide street prompt':'Show street prompt',()=>{toggleTrack(!tracked);render()})+btn('Shelve assignment',()=>open('Shelve')))
 }
 function crew(){
  const f=live()
  if(!f)return cases()
  const i=focus<0?0:focus,person=cast[i],site=address(f,i),badge=f.badges[i]
  const opts=cast.map((p,k)=>btn((f.lead===k?'★ ':'')+p[0]+(f.ruled.includes(k)?' · ruled out':''),()=>{focus=k;render(true)},i===k?'active':'')).join('')
  return title('Duty roster','Every third field action changes the shift. No one has exclusive access to a witness.')+row(opts)+
   card(person[0]+' · '+person[1],seal(inks[badge%2]+' / '+cuts[Math.floor(badge/2)])+note('Now at '+sites[site][0]+' · next shift at '+sites[address({...f,turn:f.turn+3},i)][0])+
   '<p>Trust '+f.trust[i]+'/4 &nbsp; · &nbsp; Stress '+f.stress[i]+'/2 &nbsp; · &nbsp; Questioned '+f.questioned[i]+'×</p>'+
   (f.accounts[i]?note(f.accounts[i]):'')+row(action(f.lead===i?'Clear lead':'Star lead','mark',i)+action(f.ruled.includes(i)?'Reconsider':'Rule out','rule',i))+
   (at(site)?row(action('Build rapport','rapport',i)+action('Ask about gate','ask',i,'','hot')+action('Apply pressure','press',i)+(f.cut&&f.ink?action('Present pass','confront',i):'')):trip(site,'Crew'+i)))+
   note('Some people want a direct question. Others need reassurance first. A secret alone proves nothing.')+row(nav('Leads')+btn('Open accusation',()=>open('Verdict')))
 }
 function input(id,label,max){
  return '<label>'+label+'<input id="'+id+'" inputmode="numeric" autocomplete="off" maxlength="'+max+'"></label>'
 }
 function lock(f){
  const q=puzzle(f)
  if(f.job===0){
   const v=q.frames[frame]
   return '<div class="nw-film"><svg viewBox="0 0 320 115" role="img" aria-label="Camera frame '+(frame+1)+', service tag '+v+'"><path d="M0 95H320M12 90V34H124V90M70 34V90M180 90V15H285V90" fill="none" stroke="#8aafa1" stroke-width="2"/><g transform="translate('+(42+frame*56)+' 0)"><circle cx="0" cy="38" r="11" fill="#ddd4ae"/><path d="M-12 51H12L16 87H-16Z" fill="#688782"/><rect x="-10" y="54" width="20" height="23" fill="#e5e7b7"/><text x="0" y="72" text-anchor="middle" fill="#182f32">'+v+'</text></g><text x="9" y="109" fill="white" font-size="11">CAM 03 / '+(frame===3?'AFTER CUT · DIFFERENT COAT':'TAKE 1 · FRAME '+(frame+1))+'</text></svg></div>'+
    row(q.frames.map((_,k)=>btn('Frame '+(k+1),()=>{frame=k;render()},frame===k?'active':'')).join(''))+
    input('nw-pin','Enter the three Take 1 digits in reverse playback order',3)+btn('Develop the strip',()=>act('read',$('nw-pin').value),'hot')
  }
  if(f.job===1){
   return note('Carrier '+(q.base/10).toFixed(1)+' MHz. Move three 0.1 MHz steps above it. A steady trace identifies the booth.')+
    '<output id="nw-freq">'+(frequency/10).toFixed(1)+' MHz</output><input aria-label="Tune receiver" id="nw-radio" type="range" min="875" max="930" value="'+frequency+'"><meter id="nw-strength" max="100" value="'+Math.max(0,100-Math.abs(frequency-Number(q.answer))*13)+'"></meter>'+
    row(btn('− 0.1',()=>{frequency=Math.max(875,frequency-1);fx('pin');render()})+btn('+ 0.1',()=>{frequency=Math.min(930,frequency+1);fx('pin');render()})+btn('Isolate channel',()=>act('read',frequency),'hot'))
  }
  if(f.job===2)return note('Tram 6 leaves at 21:'+stamp(q.depart)+'. It takes 8 minutes to arrive. Allow 3 minutes to change platforms. The doors seal 6 minutes after arrival.')+
    title('Which departure carried the bag?')+row(q.options.map(n=>action('21:'+stamp(n),'read',n)).join(''))
  return '<div class="nw-dials">'+q.d.map(n=>'<span>'+n+'</span>').join('')+'</div>'+note('Every dial runs one place fast. The wheel wraps from 9 to 0.')+input('nw-pin','Correct combination',3)+btn('Try the safe',()=>act('read',$('nw-pin').value),'hot')
 }
 function leads(){
  const f=live()
  if(!f)return cases()
  const job=jobs[f.job],site=f.lost?1:job.site
  return title(job.title,job.brief)+seal(['Clear','Rain','Sea mist'][f.weather]+' · '+caseStatus(f))+
   '<p>'+(!f.secured&&!f.lost?job.threat+' when the counter reaches zero. Seal the original or solve the scene before then.':f.lost?job.recovery:'The record is safe.')+'</p>'+
   row(btn('Review theory',()=>open('Verdict'),'hot')+nav('Crew')+nav('Cases'))+
   card('01  /  Service gate',f.ink?note('Reader log · '+f.ink+' ink'):at(site)?(!f.secured&&!f.lost?action('Seal original','secure'):'')+lock(f):trip(site))+
   card('02  /  Counterfoil',f.cut?note(f.cut+' punch'):note('Ask a crew member about the gate, tail the car or send a bonded pet to search Lotus Pond.')+row(nav('Crew')+(s.bond>=4?at(10)?action('Search bank','search'):trip(10):'')))+
   card('03  /  Undercover auction',f.motive?note('Bid slip · '+f.motive):at(9)?note('Pass '+f.key+'. The guest book starts at Slate on line zero. Count forward one name per line, cycling through the list. Which alias belongs to your pass?')+row(calls.map((name,i)=>action(name,'auction',i)).join('')):trip(9))+
   card('04  /  Drop site',f.route?note('Delivery to '+f.route):at(6)?input('nw-route','Control number · bundle '+f.key+' × 7 + 13. Enter the last two digits.',2)+btn('Read waybill',()=>act('route',$('nw-route').value),'hot'):trip(6))+
   (!f.tailDone?card('Optional pursuit · 10 coins',note('Follow east along the main street. Walk or use your own vehicle. Stay 4–15 m behind the mustard coupe for four sightings. A successful tail reveals the punch and drop site.')+(at(0)&&position()[0]===-1?action(f.tail?'Restart pursuit':'Start pursuit','tail','','','hot'):trip(0))):seal('Pursuit complete'))+
   (f.tip!==undefined?card('Withheld number',note('“Follow '+cast[f.tip][0]+'. Don’t ask me why.”')+(f.traced?note(f.traced):at(4)?action('Trace the call','trace'):trip(4))):'')
 }
 function verdict(){
  const f=live()
  if(!f)return cases()
  const rows=[cast.map(p=>p[0]),jobs[f.job].methods,routes]
  return title('Submit a theory','Combine the ink and punch to identify a single service pass. The records also establish intent and destination.')+
   '<div class="nw-facts">'+[f.ink,f.cut,f.motive,f.route].map((x,i)=>'<span>'+esc(x||['Missing ink','Missing punch','Missing motive','Missing route'][i])+'</span>').join('')+'</div>'+
   cast.map((p,i)=>'<p class="nw-pass">'+esc(p[0])+'<b>'+inks[f.badges[i]%2]+' · '+cuts[Math.floor(f.badges[i]/2)]+'</b></p>').join('')+
   rows.map((opts,k)=>'<label>'+['Who used the pass?','Why?','Where was the drop?'][k]+'<select id="nw-choice'+k+'"><option value="">Choose…</option>'+opts.map((t,i)=>'<option value="'+i+'">'+esc(t)+'</option>').join('')+'</select></label>').join('')+
   note('Every incorrect filing costs reputation and reduces the reward.')+row(btn('File accusation',()=>{
    const code=[0,1,2].map(i=>$('nw-choice'+i).value).join('')
    if(code.length!==3){$('nw-status').textContent='Choose all three parts first.';return}
    act('accuse',code,'Cases')
   },'hot')+nav('Leads'))
 }
 function dispatch(){
  const toggle=btn(localStorage['quay.calls']==='off'?'Enable street calls':'Silence street calls',()=>{localStorage['quay.calls']=localStorage['quay.calls']==='off'?'on':'off';render()})
  if(!s.event)return toggle+title('Dispatch desk','Take a short call between investigations. Resolve it on the first attempt for ten coins. A corrected report earns four.')+action('Accept next call','dispatch','','','hot')+(!(s.nextStreet>now())?action('Listen for a street call','street'):'')+note(s.calls+' incidents resolved')
  const e=s.event,[label,site,brief]=events[e.kind],[prompt,options,answer]=eventProblem(e)
  if(!at(site))return title(label,brief)+trip(site)+toggle
  return title(label,brief)+toggle+card('At the scene',note(prompt)+row(options.map((op,i)=>btn(op,()=>{
   if(answer.length===1)return act('respond',i)
   if(e.kind===0&&sequence.includes(i))return
   if(sequence.length===answer.length)sequence=[]
   sequence.push(i);fx('pin');render()
  })).join(''))+(answer.length>1?note(sequence.map(i=>options[i]).join('  →  ')||'Select '+answer.length+' in order.')+row(btn('Reset',()=>{sequence=[];render()})+btn('Confirm',()=>{const code=e.kind===0?sequence.sort().join(''):sequence.join('');sequence=[];act('respond',code)},'hot',sequence.length!==answer.length)):''))
 }
 function games(){
  const game=s.game
  if(round!==game?.at){round=game?.at;pairs=[];peek=[];busyPair=false}
  const line=game?.kind==='cast'
  const table=game?.kind==='deal'
  return title('Off duty','Earn coins for your office, or take a companion home.')+
   card('Town life',note('Land fish for the market, buy rides and dress your detective. Your career carries across cases.')+btn('Fishing & market',()=>career.open(),'hot'))+
   card('Lotus Pond · quick cast',at(10)?(line?'<div class="nw-water"><span id="nw-float">│</span></div><p id="nw-bite" role="status">Wait for a bite…</p>'+action('Reel in','reel','','','hot'):action('Cast line','cast','','','hot'))+
   (!s.adopted?row(action('Adopt cat','adopt','Cat')+action('Adopt dog','adopt','Dog')):note('Your '+s.adopted.toLowerCase()+' is at home.')):trip(10))+
   note('Longest catch · '+s.best+' cm. Species · '+(s.stock.map(i=>fish[i]).join(', ')||'None yet'))+
   card('South Arcade · Find the pairs',!at(9)?trip(9):table?'<div class="nw-pairs">'+game.cards.map((v,i)=>btn(pairs.includes(i)||peek.includes(i)?['Moon','Bell','Star','Key'][v]:'? '+(i+1),()=>{
    if(busyPair||pairs.includes(i)||peek.includes(i))return
    peek.push(i);fx('paper')
    if(peek.length===2){
     if(game.cards[peek[0]]===game.cards[peek[1]]){
      pairs.push(...peek);peek=[];fx('find')
      if(pairs.length===8)return act('pairs',pairs.join(''))
     }else{busyPair=true;const old=round;setTimeout(()=>{if(old!==round)return;busyPair=false;peek=[];if(active()&&page==='Off duty')render()},850)}
    }
    render()
   },pairs.includes(i)?'active':'',pairs.includes(i))).join('')+'</div>':action('Deal cards','deal','','','hot'))+note(s.arcade+' arcade rounds won.')
 }
 function home(){
  if(!at(11))return title('Home office','Furniture and your companion appear inside your actual house. Travel to the door, then enter Home to see them.')+trip(11)
  return title('Home office','Use coins to furnish the room. Store or display purchases without paying again.')+
   card('Companion',s.adopted?seal(s.adopted+' · Bond '+s.bond+'/4')+(s.bond===4?note('Your companion can now search the pond for a counterfoil.'):note(s.bond%2?'A ball rolls towards your feet.':'The bowl is empty.')+row(action('Feed','care','feed')+action('Play fetch','care','play'))):nav('Off duty'))+
   '<div class="nw-grid">'+decor.map(([name,cost],i)=>card(name,action(s.wear.includes(i)?'Store':s.owned.includes(i)?'Display':'Buy · '+cost+' coins','decor',i))).join('')+'</div>'+btn('Look around',()=>panel.close(),'hot')
 }
 function archive(){
  const complete=Object.keys(s.fragments).length===4
  return title('The Crescent ledger','A signature keeps turning up in unrelated files. Close each assignment once to assemble the four envelope seals.')+
   jobs.map((j,i)=>card(j.title,s.fragments[i]?seal('Seal '+s.fragments[i])+note(j.trace):seal('Missing'))).join('')+
   (s.final?card('Internal memorandum',note('The bicycle bell belongs to the records clerk. The copied keys, rerouted mail and false broadcast bought him six minutes alone with the eviction ledger. Your own duty photographs were filed one day before you arrived. Someone is still issuing orders.')):complete?at(11)?input('nw-ledger','Enter the seals in archive order, from the negative to the watch.',4)+btn('Unlock ledger',()=>act('final',$('nw-ledger').value),'hot'):trip(11):'')+
   title('Recent closures')+s.files.map(e=>note(jobs[e.job].title+' · '+cast[e.who][0]+' · '+routes[e.route]+(e.lost?' · Original lost':' · Original recovered')+' · '+e.award+' coins')).join('')
 }
 function render(reset=false){
  const y=reset?0:$('nw-body')?.scrollTop||0
  const left=reset?0:$('nw-tabs')?.scrollLeft||0
  const openTab=page
  const values=reset?[]:[...document.querySelectorAll('#nw-body input:not([type=range]),#nw-body select')].map(e=>[e.id,e.value])
  buttons=[]
  const navs=labels.map(nav).join('')
  const body=({Breakwater:breakwater,Cases:cases,Crew:crew,Leads:leads,Dispatch:dispatch,'Off duty':games,Home:home,Archive:archive,Verdict:verdict,
    Shelve:()=>title('Shelve this file?','Current leads will be lost. Your main case, coins, purchases and closed files are safe.')+row(action('Confirm shelving','shelve','','Cases')+nav('Cases'))})[page]()
  show('nightwatch','<section class="nw"><div class="nw-heading"><small>Lantern Quay   /   Special assignments</small><h2>Night Watch</h2><div>'+s.credits+' coins &nbsp; · &nbsp; Reputation '+s.rep+'/9 &nbsp; · &nbsp; '+s.wins+' solved</div></div><div class="tabs" id="nw-tabs">'+navs+'</div><div id="nw-body">'+body+'</div><footer id="nw-status" role="status">'+esc(error||s.history[0]?.line||'Select a file or take a dispatch call.')+'</footer></section>')
  buttons.forEach((fn,i)=>$('nw-'+i).onclick=()=>{if(!pending){error='';fn()}})
  $('nw-body').scrollTop=y;$('nw-tabs').scrollLeft=left
  if(reset)$('nw-tabs').querySelector('.active')?.scrollIntoView({block:'nearest',inline:'nearest'})
  if(openTab===page)for(const [id,value] of values)if($(id))$(id).value=value
  if($('nw-radio'))$('nw-radio').oninput=e=>{
   frequency=+e.target.value;$('nw-freq').textContent=(frequency/10).toFixed(1)+' MHz'
   $('nw-strength').value=Math.max(0,100-Math.abs(frequency-Number(puzzle(s.file).answer))*13);fx('radio')
  }
 }
 track.onclick=()=>open(arrival?.page||(live()?'Leads':s.event?'Dispatch':'Cases'))
 let nextStreet=Date.now()+65000
 setInterval(()=>{
  if(document.hidden||!get())return
  if(Date.now()>nextStreet&&!pending&&!panel.open&&!s.event&&!live()&&!s.game&&(!s.bw||s.bw.stage===7)&&(get().solo||get().seat===0)&&localStorage['quay.calls']!=='off'){
   nextStreet=position()[0]===-1?Date.now()+160000:Date.now()+5000
   if(position()[0]===-1)void act('street')
  }
  const t=live()?.tail
  if(t){
   paintTrack()
   const p=position(),car=target(t,now()),gap=car.x-p[1]
   if(!pending&&now()>nextCheck&&now()>=t.start&&now()-t.last>=2250&&p[0]===-1&&((gap<=15&&Math.abs(p[2]-car.z)<6)||car.x>=53)){
    nextCheck=now()+900;void act('track')
   }
  }
  if(s.game?.kind==='cast'&&active()&&$('nw-bite')){
   const elapsed=now()-s.game.at-s.game.bite
   const text=elapsed<0?'Wait for a bite…':elapsed<=1900?'Bite! Reel now.':'Bait gone. Reel in to reset.'
   if($('nw-bite').textContent!==text){
    $('nw-bite').textContent=text;$('nw-float').classList.toggle('down',elapsed>=0)
    if(elapsed>=0&&elapsed<1900)fx('pin')
   }
  }
 },200)
 return {update,open,pins}
}
