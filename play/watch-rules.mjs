// Night Watch shares one deterministic rules engine between local saves and
// authenticated rooms. Only watchView is projected over the network.
export const sites=[
 ['Grand Cinema',-32,1],['Quay Library',32,1],['Motor Works',0,-23],['Orchid House',0,49],
 ['Wave FM',64,1],['Clock Museum',-96,25],['Post Office',128,-47],['North Observatory',0,-119],
 ['Harbour Studio',-160,1],['South Arcade',160,97],['Lotus Pond',32,25],['Home',0,22],
 ['East crossing',96,2],['West crossing',-64,2],['Market',64,26],['Depot',-32,26]]
export const jobs=[
 {title:'The last negative',site:8,brief:'The only photograph of a dockside eviction has vanished. The studio camera sees the exit in a mirror. Its recording runs backwards.',object:'negative',act:'sold the only print',threat:'The negative goes into the acid bath',recovery:'A strip of dry film stuck to the tongs.',methods:['Cover an eviction','Buy a press pass','Protect a source','Clear a family debt'],trace:'The fixer left a crescent burn on the emulsion.'},
 {title:'The ghost frequency',site:4,brief:'Someone broadcast a false evacuation order from a locked booth. Three scrambled signals lie under the weather report. Find the one sent from inside.',object:'master tape',act:'sold access to the transmitter',threat:'An automatic erase wipes the master tape',recovery:'A taxi dispatcher kept an air check.',methods:['Divert a shipment','Run a pirate station','Clear the north pier','Collect insurance'],trace:'Under the last syllable is a bicycle bell ringing twice.'},
 {title:'An empty carriage',site:15,brief:'A mailbag vanished between the last three stops of the tram. Only one transfer was possible before the conductor sealed the doors.',object:'mailbag',act:'diverted the registered mail',threat:'The last tram leaves with the bag',recovery:'The conductor kept the carbon half of the ticket.',methods:['Intercept a will','Hide a court notice','Steal bearer bonds','Delay a dismissal'],trace:'A tiny crescent has been clipped out of the ticket.'},
 {title:'The borrowed hour',site:5,brief:'A key was copied during an auction rehearsal. The thief intends to swap the founder’s watch before the hammer falls. The three clock faces disagree.',object:'watch',act:'ordered a brass replica',threat:'The buyer leaves with the original',recovery:'The buyer kept the brass replacement and its wrapping.',methods:['Forge provenance','Recover an heirloom','Sink the auction','Hide a dedication'],trace:'A crescent inside the case surrounds two stamped dots.'}
]
export const cast=[
 ['Ira Bose','projectionist','I lent my booth key to my sister. She sleeps there after the late shift.','I keep a seat empty in the front row. I promised her.','patient'],
 ['Dev Malik','mechanic','I sell scrap after hours. The garage thinks it goes to recycling.','I know the sound of every motor here. Even yours.','direct'],
 ['Noor Das','courier','I was carrying a second passport for a runaway. I promised to keep quiet.','You can write that down. Just leave my brother out of it.','patient'],
 ['Sol Reed','auctioneer','I bid against myself last winter. One painting was about to go for nothing.','I remember bidders by their shoes. Never their faces.','direct']
]
export const inks=['Vermilion','Indigo'],cuts=['Round','Square'],routes=['North pier','Freight yard','Orchard','West quay']
export const fish=['Silver carp','Reed perch','Mirror koi','Lantern eel']
export const events=[
 ['Grid failure',12,'A transformer has tripped. Only the two switches that sum to the load can safely restore power.'],
 ['A dog without a collar',10,'Biscuit bolted when a car backfired. Follow the newest prints to the right gate.'],
 ['The second courier',6,'Two drivers claim the sealed parcel. The real one knows the countersign.'],
 ['The ransom postcard',11,'A photograph of your own front door arrived in the post. Identify where the photographer stood.'],
 ['A strange broadcast',7,'A distress call repeats three intervals. Send the echo in reverse.'],
 ['The broken till',9,'The clerk says the till balances. Audit the receipts before the owner calls the police.'],
 ['The crossing',13,'A runner fled a car at the west crossing. Check the time on the fuel slip.'],
 ['A voice upstairs',3,'Someone is calling from a locked flat. Identify the window for the rescue crew.'],
 ['The angler’s tin',10,'A fisherman has hooked a sealed tin. His catch record may identify its owner.'],
 ['A shadow at the depot',15,'A brown car followed you home. Match its plates against the garage ledger.']
]
export const decor=[['Harbour rug',12],['Reading lamp',18],['Window garden',24],['Trophy shelf',30]]
export const calls=['Slate','Heron','Ember','Finch']
export const freshWatch=()=>({rev:0,credits:20,rep:3,wins:0,files:[],fragments:{},owned:[],wear:[],adopted:'',bond:0,stock:[],best:0,arcade:0,calls:0,history:[],final:false,visit:0})
const mod=(n,m)=>(n%m+m)%m
export const address=(file,i)=>[1,2,3,6,0,7,9,14][mod(file.shift+i*2+Math.floor(file.turn/3),8)]
export const target=(t,now)=>({x:-25+Math.min(78,Math.max(0,(now-t.start)/1000)*t.speed),z:2.8})
export const stamp=(n)=>String(n).padStart(2,'0')
export const colors=['#923f30','#355674']
export function puzzle(f){
 const {key:k,job:j}=f
 // Each is solved from public constraints. These have no dependence on the culprit.
 if(j===0)return {frames:[(k+4)%10,(k+1)%10,k%10,(k+6)%10],answer:[k%10,(k+1)%10,(k+4)%10].join('')}
 if(j===1)return {answer:String(881+3*k),base:878+3*k}
 if(j===2){
  const depart=3+k,arrive=depart+8
  return {depart,arrive,options:[arrive+1,arrive+4,arrive+9].map((v,i,a)=>a[(i+k)%3]),answer:String(arrive+4)}
 }
 const d=[(k+2)%10,(k+5)%10,(k+8)%10]
 return {d,answer:d.map(n=>(n+9)%10).join('')}
}
function shuffle(n,random){
 const a=Array.from({length:n},(_,i)=>i)
 for(let i=n-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}
 return a
}
export function watchView(s){
 if(!s)return null
 const {secret,...publicState}=s
 return publicState
}
export function nearby(pos,site){
 const [,x,z]=sites[site]
 return !!pos&&((pos[0]===-1&&Math.hypot(pos[1]-x,pos[2]-z)<7.5)||(site===11&&pos[0]===3)||(site<=9&&pos[0]===site+4))
}
export function caseStatus(f){return f.lost&&f.ink?"Backup recovered":f.secured?'Secured':f.lost?'Original lost':(f.limit-f.turn)+' moves left'}
export function eventProblem(event){
 const {kind:j,key:k}=event
 switch(j){
 case 6:return ['The car reached the crossing at 20:'+(20+k)+', six minutes after leaving the pumps. Which slip?', [18,14,16].map(t=>'20:'+(t+k)),[1]]
 case 7:return ['The caller is one floor above flat '+(12+k)+'. Four flats per floor.',[3,5,4].map(n=>'Flat '+(12+k+n)),[2]]
 case 8:return ['Flowers are stamped on the tin. A reed seller, a florist and a mechanic lost their tackle. The florist has already claimed a bag. Only the reed seller uses tins.',['Reed seller','Florist','Mechanic'],[0]]
 case 9:return ['The driver reversed the last two digits of '+(81+k%7)+' on the false plate. Which digits did you see?', [String(81+k%7).split('').reverse().join(''),String(81+k%7),String(41+k)],[0]]
 case 0:return ['Load '+(10+k)+' A. Choose the pair.',[3,7+k,4,9+k].map(n=>n+' A'),[0,1]]
 case 1:return ['The freshest trail is the only paw print on top of the rain marks.',['Wet silt fills paw','Paw cuts through silt','Rain covers paw'],[1]]
 case 2:return ['Dispatch says the driver repeats the word AFTER '+calls[k%4]+'. The roster wraps around. '+calls.join(' · '),calls,[(k+1)%4]]
 case 3:return ['The photo shows your east wall and a shadow stretching west, straight towards the house. Where was the camera?',['Behind the west fence','Across the east road','On the roof'],[1]]
 case 4:{const a=shuffleEcho(k);return ['Incoming pulses   '+a.join(' — '),['1','2','3'],a.reverse().map(x=>x-1)]}
 default:{const total=9+k;return ['Opening float 20. Tickets '+total+'. Refund 4. Counted '+(33+k)+'. What is wrong?',['Short by 4','Exactly right','Over by 8'],[2]]}
 }
}
function shuffleEcho(k){return [k%3+1,(k+2)%3+1,(k+1)%3+1]}
export function applyWatch(s,m,seat,pos,now=Date.now(),random=Math.random,duo=false){
 const op=m.op,v=m.value??'',n=Number(v),f=s.file
 const fail=message=>({error:message})
 if(!Number.isSafeInteger(m.rev)||m.rev!==s.rev)return fail('Your partner updated the file. Check the latest entry.')
 const pick=(size)=>Number.isInteger(n)&&String(n)===v&&n>=0&&n<size
 const at=site=>nearby(pos,site)
 const add=(line)=>{s.history=[{line,seat,at:now},...s.history].slice(0,36)}
 const earn=(amount)=>{s.credits+=amount}
 const reputation=d=>{s.rep=Math.max(0,Math.min(9,s.rep+d))}
 const seed=size=>Math.floor(random()*size)
 const person=()=>pick(4)&&at(address(f,n))
 function move(){
  f.turn++
  if(f.turn===2){f.tip=seed(4);add('Caller ID withheld. “Follow '+cast[f.tip][0]+'. Don’t ask me why.”')}
  if(f.turn===3)add('Shift change. The crew have moved to their next stops.')
  if(!f.secured&&!f.lost&&f.turn>=f.limit){f.lost=true;add(jobs[f.job].threat+'. Find the backup at the library.')}
  if(f.turn===5&&!f.tailDone)add('A mustard coupe has been spotted outside the cinema.')
 }
 const ink=()=>inks[f.badges[s.secret.who]%2]
 const cut=()=>cuts[Math.floor(f.badges[s.secret.who]/2)]
 function expose(){
  f.ink=ink();add('Reader log · '+f.ink+' ink at the service gate.')
 }
 function clue(){
  f.cut=cut();add('Counterfoil · '+f.cut+' punch. Compare the crew passes.')
 }
 if(op==='bw'){
  const b=s.bw??{stage:0,prints:seed(3),found:{},order:'',team:0}
  if(b.stage===0&&['pond','stall'].includes(v)){
   if(!at(v==='pond'?10:14)||b.found[v]!=null)return fail('Inspect the unsearched site on foot.')
   if(duo&&Object.values(b.found).includes(seat))return fail('Your partner needs to secure the second exhibit.')
   b.found[v]=seat;add(v==='pond'?'A relay sealed with a thumbprint.':'Till log recovered. Power failed at 21:10.')
   if(Object.keys(b.found).length===2){b.stage++;if(duo)b.team++}
  }else if(b.stage===1&&pick(3)){
   if(n!==b.prints)return fail('The breaks in the ridges differ. Compare the position of the notch.')
   b.stage++;add('The print belongs to the Wave FM engineer.')
  }else if(b.stage===2&&at(4)&&['listen','push'].includes(v)){
   b.kind=v==='listen';b.stage++;add(b.kind?'Mira trusts you with her tape.':'Mira asks for a lawyer. Her console is still running.')
  }else if(b.stage===3&&at(4)&&['log','print'].includes(v)){
   if(v!==(b.kind?'log':'print'))return fail('That exhibit does not contradict this statement.')
   b.stage++;earn(25);add('Black Water closed · +25. Mira names the postmaster.')
  }else if(b.stage===4&&pick(4)&&!b.order.includes(v)){
   b.order+=v
   if(b.order.length===4){
    if(b.order==='2031'){b.stage++;add('The stolen mail was already gone before the siren.')}
    else{b.order='';add('The times conflict. Reconstruct the sequence again.')}
   }
  }else if(b.stage===5&&['post','clock'].includes(v)&&at(v==='post'?6:5)){
   if(!b.sync||duo&&now-b.sync.time>90000){b.sync={site:v,time:now,seat};add('Relay armed at '+v+'.')}
   else{
    if(b.sync.site===v||duo&&b.sync.seat===seat)return fail('Operate the other relay'+(duo?' with your partner.':'.'))
    b.stage++;if(duo)b.team++;add('A ledger emerges from the pneumatic tube. The postmaster signed every order.')
   }
  }else if(b.stage===6&&['press','seal'].includes(v)){
   b.end=v;b.stage++;b.award=(v==='press'?60:35)+10*b.team
   reputation((b.kind?1:0)+(v==='seal'?2:-1));earn(b.award)
   add('Dead Letters closed · +'+b.award+' coins. '+(v==='press'?'The names hit the front page.':'The witnesses enter protection.'))
  }else return fail('Check the active file and your location.')
  s.bw=b
 }else if(op==='open'){
  if(f&&!f.closed||!pick(4))return fail('Finish or archive the active file first.')
  const who=seed(4),job=n
  s.secret={who,motive:seed(4),route:seed(4)}
  s.file={job,key:1+seed(14),shift:seed(8),badges:shuffle(4,random),turn:0,limit:s.rep>=6?7:5,secured:false,lost:false,
   questioned:[0,0,0,0],trust:Array(4).fill(s.rep<2?0:1),stress:[0,0,0,0],accounts:{},ruled:[],proof:[],lead:-1,wrong:[],weather:seed(3)}
  add('New file · '+jobs[n].title+'. Each field action advances one move.')
 }else if(op==='street'){
  if(s.event||s.nextStreet>now)return fail('The duty line is busy.')
  const kind=[6,7,8,9,0,3,4,1][(s.streetCount||0)%8]
  s.streetCount=(s.streetCount||0)+1;s.nextStreet=now+150000
  s.event={kind,key:seed(8),attempts:0};add('Incoming call · '+events[kind][0])
 }else if(op==='dispatch'){
  if(s.event)return fail('A call is already open.')
  const kind=mod((s.lastCall??seed(6))+1+seed(5),6)
  s.event={kind,key:seed(8),attempts:0};s.lastCall=kind
  add('Dispatch · '+events[kind][0])
 }else if(op==='respond'){
  if(!s.event||!at(events[s.event.kind][1]))return fail('Attend the call at the marked location.')
  const [,,answer]=eventProblem(s.event)
  if(answer.join('')!==v){s.event.attempts++;add('Dispatch rejected that response. Recheck the scene.')}
  else{earn(s.event.attempts?4:10);s.calls++;reputation(1);add(events[s.event.kind][0]+' resolved.');s.event=null}
 }else if(op==='adopt'){
  if(!at(10)||s.adopted||!['Cat','Dog'].includes(v))return fail('Visit the Lotus Pond shelter. Your home has room for one animal.')
  s.adopted=v;add('Adopted a '+v.toLowerCase()+'. Visit home to meet your companion.')
 }else if(op==='decor'){
  if(!at(11)||!pick(4))return fail('Return home to furnish your office.')
  if(!s.owned.includes(n)){
   if(s.credits<decor[n][1])return fail('Earn more coins on a call or at the arcade.')
   s.owned.push(n);earn(-decor[n][1])
  }
  if(s.wear.includes(n))s.wear=s.wear.filter(i=>i!==n);else s.wear.push(n)
  add(decor[n][0]+(s.wear.includes(n)?' displayed.':' stored.'))
 }else if(op==='care'){
  if(!at(11)||!s.adopted||s.bond>=4)return fail('Your companion is resting.')
  if(v!==(s.bond%2?'play':'feed'))return fail('Check the pet’s mood first.')
  s.bond++;add(s.bond===4?'Your companion can now find a hidden counterfoil.':'Your companion looks happier.')
 }else if(op==='cast'||op==='deal'){
  if(!at(op==='cast'?10:9))return fail('Visit the pond or the arcade first.')
  if(s.game&&now-s.game.at<(s.game.kind==="cast"?s.game.bite+1900:2000))return fail('Finish this round first.')
  s.game={at:now,owner:seat,kind:op,key:seed(5)}
  if(op==='deal')s.game.cards=shuffle(8,random).map(x=>x%4)
  else s.game.bite=1400+s.game.key*365
  add(op==='cast'?'Line cast. Wait for the float to dip.':'Arcade table dealt. Find four pairs.')
 }else if(op==='reel'||op==='pairs'){
  const g=s.game
  if(!g||!at(op==='reel'?10:9)||g.kind!==(op==='reel'?'cast':'deal'))return fail('Start a new round.')
  if(op==='reel'){
   const t=now-g.at-g.bite
   if(t<0||t>1900)add(t<0?'Too early. The hook came back empty.':'Too late. The fish took the bait.')
   else{const id=g.key%4,size=10+seed(45);s.best=Math.max(size,s.best);if(!s.stock.includes(id))s.stock.push(id);earn(3+id);add(fish[id]+' · '+size+' cm. Released safely.')}
  }else{
   const moves=v.split('').map(Number)
   if(!/^[0-7]{8}$/.test(v)||new Set(moves).size!==8||moves.some((x,i)=>i%2&&g.cards[x]!==g.cards[moves[i-1]]))return fail('Match all four pairs.')
   s.arcade++;earn(6);add('All four pairs matched. Six coins paid out.')
  }
  s.game=null
 }else if(op==='final'){
  if(s.final||Object.keys(s.fragments).length<4||!at(11))return fail('Gather the four fragments and return home.')
  if(v!=='2143'){add('That sequence does not fit the marks on the envelopes.')}
  else{s.final=true;earn(60);reputation(2);add('The Crescent ledger opened. The watcher was inside the bureau.')}
 }else{
  if(!f||f.closed)return fail('Open a Night Watch file.')
  if(op==='shelve'){
   f.closed='shelved';s.secret=null;f.tail=null;add('File shelved. The bureau will issue a new lead.')
  }else if(op==='secure'){
   if(!at(jobs[f.job].site)||f.lost||f.secured)return fail('The original is no longer available.')
   f.secured=true;add('Original sealed in protective paper. The deadline is lifted.');move()
  }else if(op==='read'){
   if(f.ink||!at(f.lost?1:jobs[f.job].site))return fail('Check the location of the current record.')
   if(v!==puzzle(f).answer){add('The lock clicks shut. The reading is wrong.');move()}
   else{if(!f.secured)f.secured=true;expose();move()}
  }else if(op==='search'){
   if(!at(10)||f.cut||s.bond<4)return fail('A bonded companion can search the bank.')
   clue();move()
  }else if(op==='trace'){
   if(f.tip===undefined||f.traced||!at(4))return fail('A trace requires a live tip at Wave FM.')
   f.traced=f.tip===s.secret.who?'Confirmed by the booth log.':'False lead. That pass never entered the booth.'
   if(f.tip!==s.secret.who&&!f.ruled.includes(f.tip))f.ruled.push(f.tip)
   add('Traced call · '+f.traced);move()
  }else if(op==='tail'){
   if(f.tailDone||!at(0))return fail('Start outside Grand Cinema.')
   f.tail={start:now+2500,speed:pos[4]?5.1:2.45,hits:0,last:0};add('Stay behind the mustard coupe. Keep a gap of 4–15 metres.')
  }else if(op==='track'){
   if(!f.tail||pos?.[0]!==-1)return fail('No car in sight.')
   const car=target(f.tail,now),gap=car.x-pos[1]
   if(now-f.tail.last<2200||now<f.tail.start)return fail('Wait for the next sighting.')
   if(now-f.tail.start>78000/f.tail.speed||gap<3&&Math.abs(car.z-pos[2])<6){
    f.tail=null;add('The driver slipped away. Restart at the cinema.');move()
   }else if(gap>=4&&gap<=15&&Math.abs(car.z-pos[2])<6){
    f.tail.last=now;f.tail.hits++
    if(f.tail.hits>=4){f.tail=null;f.tailDone=true;clue();f.route=routes[s.secret.route];add('Tail complete · drop at '+f.route+'.');move()}
   }else return fail('Keep the coupe in sight.')
  }else if(op==='mark'){
   if(!pick(4))return fail('Choose a suspect.')
   f.lead=f.lead===n?-1:n
  }else if(op==='rule'){
   if(!pick(4))return fail('Choose a suspect.')
   f.ruled=f.ruled.includes(n)?f.ruled.filter(x=>x!==n):[...f.ruled,n]
  }else if(op==='rapport'||op==='press'||op==='ask'||op==='confront'){
   if(!person())return fail('The witness has moved. Check the duty roster.')
   const empathetic=cast[n][4]==='patient',count=f.questioned[n]
   if(op==='rapport'){
    f.trust[n]=Math.min(4,f.trust[n]+(empathetic?2:1));f.stress[n]=Math.max(0,f.stress[n]-1);add(cast[n][0]+' · '+cast[n][3])
   }else if(op==='press'){
    f.stress[n]++;f.trust[n]=Math.max(0,f.trust[n]-1)
    if(f.stress[n]>=3){reputation(-1);f.stress[n]=2;add('Witness complained to the bureau. Try a calmer approach.')}
    else{f.accounts[n]=cast[n][2];add(cast[n][0]+' · '+f.accounts[n])}
   }else if(op==='ask'){
    f.questioned[n]++
    if(f.stress[n]>=2){add(cast[n][0]+' · “Give me a moment. I need to breathe.”')}
    else if(f.trust[n]>=(empathetic?2:1)){
     clue();f.accounts[n]=n===s.secret.who?'My pass was in my locker. Nobody touched it.':'The guard stamped the counterfoil. I saw the shape when he held it up.'
     add(cast[n][0]+' · '+(count?'I already told you. ':'')+f.accounts[n])
    }else add(cast[n][0]+' · “You expect me to trust you with that?”')
   }else{
    if(!f.ink||!f.cut)return fail('Compare both halves of the pass first.')
    if(n===s.secret.who){f.confession=true;f.route=routes[s.secret.route];add(cast[n][0]+' · “Yes. I went to '+f.route+'. But the order came from above.”')}
    else{reputation(-1);add('The punch and ink together clear this witness. Trust in the bureau falls.');f.trust[n]=0}
   }
   move()
  }else if(op==='auction'){
   if(!at(9)||!pick(4)||f.motive)return fail('Attend the back-room auction at South Arcade.')
   if(n!==f.key%4){add('The doorman rejected that alias. Check the rotated guest list.');move()}
   else{f.motive=jobs[f.job].methods[s.secret.motive];add('Undercover · instruction on a signed bid slip: '+f.motive+'.');move()}
  }else if(op==='route'){
   if(!at(6)||f.route)return fail('Check the post office manifest.')
   if(v!==String((f.key*7+13)%100).padStart(2,'0')){add('The clerk returned the waybill. Recalculate the control number.');move()}
   else{f.route=routes[s.secret.route];add('Waybill · package addressed to '+f.route+'.');move()}
  }else if(op==='accuse'){
   if(!f.ink||!f.cut||!f.motive||!f.route||!/^[0-3]{3}$/.test(v))return fail('File the ink, punch, motive and destination first.')
   const {who,motive,route}=s.secret
   if(v!==''+who+motive+route){
    if(f.wrong.includes(v))return fail('The bureau already rejected that theory.')
    f.wrong.push(v);reputation(-1);add('The accusation contradicts the file. A correction has been printed in the local paper.');move()
   }else{
    const award=Math.max(10,30+(f.lost?0:10)+(f.tailDone?10:0)+(f.confession?5:0)-5*f.wrong.length)
    earn(award);s.wins++;reputation(1)
    f.closed='solved';f.tail=null;f.solution={who,motive,route,award};s.secret=null
    s.fragments[f.job]=[2,1,4,3][f.job]
    s.files=[{job:f.job,who,route,motive,lost:f.lost,award},...s.files].slice(0,12)
    add(cast[who][0]+' identified. '+award+' coins. '+jobs[f.job].trace)
   }
  }else return fail('Unknown watch action.')
 }
 s.rev++;return {changed:true}
}
