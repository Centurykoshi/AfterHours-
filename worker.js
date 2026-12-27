const norm=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'')
const fail=message=>({type:'error',message})
const key=()=>crypto.randomUUID().replaceAll('-','')
const ttl=86400000
// Keep receipts throughout the active room, rather than evicting an old ID
// and silently allowing its replay. The original 60 visible notes remain.
const NOTE_RECEIPTS_PER_SEAT=128
const noteIdPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const noteDigest=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),x=>x.toString(16).padStart(2,'0')).join('')
// The clues stay server-only and retain their original seat, ordering and
// physical object identity. The optional interview never changes a solution.
function clueSpot(j,seat,k){return ((k+j)%3)*4+(seat*2+Math.floor(k/3)+j)%4}
// Date metadata records actual accepted server actions, never the fictional
// chronology and never estimated backward for pre-upgrade room saves.
const validTime=at=>Number.isSafeInteger(at)&&at>0
function spotMeta(r,j,id){
 const m=r.foundMeta?.[j]?.[id]
 return m&&validTime(m.at)&&(m.by===0||m.by===1)?{foundAt:m.at,foundBy:m.by}:{}
}
function witnessTimes(status){
 return {...(status?.heard&&validTime(status.heardAt)?{heardAt:status.heardAt}:{}),...(status?.challenged&&validTime(status.challengedAt)?{challengedAt:status.challengedAt}:{})}
}
function spots(r,i,j){
 const result=[]
 catalog[r.id].acts[j].clues.forEach((lines,seat)=>{
 const n=Math.min(6,lines.length)
 for(let k=0;k<n;k++){
 const id=clueSpot(j,seat,k)
 const found=j<r.index||r.solved||!!r.found?.includes(id)
 result.push({id,seat,found,lines:found?lines.filter((_,a)=>a%n===k):[],...(found?spotMeta(r,j,id):{})})
 }
 })
 return result
}
function topics(r,j){return interviews[r.id]?.[j]??[]}
function topicStatus(r,j,id){return r.interviews?.[j]?.[id]??null}
function accessible(r,i,t){return r.solo||t.seat===i}
function foundEvidence(r,i,j){
 const act=catalog[r.id].acts[j],found=[]
 act.clues.forEach((lines,seat)=>{
  if(!r.solo&&seat!==i)return
  const n=Math.min(6,lines.length)
  lines.forEach((label,ix)=>{
   const spot=clueSpot(j,seat,ix%n)
   if(j<r.index||r.solved||r.found?.includes(spot))found.push({id:`${seat}:${ix}`,label,spot,seat,...spotMeta(r,j,spot)})
  })
 })
 return found
}
function interviewView(r,i,j){
 const active=j===r.index&&!r.solved,available=topics(r,j)
 const visible=available.filter(t=>accessible(r,i,t)).map(t=>{
  const status=topicStatus(r,j,t.id),heard=!!status?.heard,challenged=!!status?.challenged
  return {id:t.id,venue:t.venue,title:t.title,host:t.host,seat:t.seat,heard,challenged,active,...witnessTimes(status),
   ...(heard?{claim:t.claim,followup:t.followup}:{}),
   ...(challenged?{correction:t.correction}:{}),
   ...(heard&&!challenged&&active?{evidenceOptions:foundEvidence(r,i,j)}:{evidenceOptions:[]})}
 })
 // Only the status of a partner's successful cross-check is shared. Their
 // claim, correction and target remain private.
 const corroborated=available.filter(t=>topicStatus(r,j,t.id)?.challenged&& !accessible(r,i,t)).map(t=>{const at=topicStatus(r,j,t.id)?.challengedAt;return {id:t.id,title:t.title,venue:t.venue,seat:t.seat,...(validTime(at)?{challengedAt:at}:{})}})
 return {interviews:visible,corroborated}
}
// Pool the former quotas so existing rooms keep the same target.
function evidenceProgress(r,j){
 const counts=catalog[r.id].acts[j].clues.map(lines=>Math.min(6,lines.length))
 const quota=n=>Math.round(n*0.45)
 const evidenceTarget=r.solo?quota(counts[0]+counts[1]):quota(counts[0])+quota(counts[1])
 const evidenceCount=j===r.index?new Set(r.found||[]).size:Object.keys(r.foundMeta?.[j]||{}).length
 return {evidenceTarget,evidenceCount,leadsLeft:Math.max(0,evidenceTarget-evidenceCount)}
}
function choices(b,a,j){
 if(a.options)return a.options.map(options=>({count:1,options}))
 const extras=[
 [['Arch','Mint','Stable','Well','Cinema','Pantry','Jetty','Gate'],['Drum','Rose','Pearl','Kite','Bell','Moon'],['23:27','23:32','23:37','23:42','23:47']],
 [['Clove','Fennel','Lemon','Ginger','Almond','Chilli'],['Lift','Kitchen','Studio','Bar','Roof','Lobby','Garage','Pool'],['The','staff','entire','night','day','chief','only','editor']],
 [['Quay','Pier','Market','Station','Shrine','Museum','Fort','Mill'],['Silver','Copper','Olive','Ivory','Violet','Indigo'],['North','South','East','West']]
 ]
 return a.answers.map((xs,k)=>({count:xs.length,options:[...new Set([...xs,...(j===3&&extras[books.indexOf(b)]?extras[books.indexOf(b)][k]:xs.every(x=>b.cast.includes(x))?b.cast:[])])].sort()}))
}
function view(r,i,version){
 return {...caseView(r,i,version),originalCase:r.originalCase??r.id,caseEpoch:r.caseEpoch||0,pausedCases:Object.keys(r.savedCases||{}).map(Number)}
}
function caseView(r,i,version){
 if(r.caseMode===MURDER_MODE)return murderView(r,i,version)
 const b=catalog[r.id]
 const pages=b.acts.slice(0,r.index+1).map((a,j)=>({
   choices:choices(b,a,j),name:a.name,scene:a.scene,rules:a.rules,fun:a.fun,fields:a.fields,
   spots:spots(r,i,j),
   ...evidenceProgress(r,j),
   ...interviewView(r,i,j),
   hints:a.hints.slice(0,j===r.index?r.hints:0),
   ...(j<r.index||r.solved?{answers:a.answers.map(xs=>xs.join(' · ')),proof:a.proof,reveal:a.reveal}:{})
 }))
 return {type:'room',version,points:r.points||0,born:r.born,partner:r.pos?.[1-i]??null,avatar:(i+(r.avatar||0))%2,otherLeft:0,solo:r.solo,id:r.id,title:b.title,cast:b.cast,role:r.solo?'Both case files':b.roles[i],seat:i,code:r.code,key:r.keys[i],online:r.keys.length===2,ready:r.ready,notes:r.notes,pages}
}
async function processAction(db,m){
 const now=Date.now()
 if(m.type==='menu')return caseMenu(catalog)
 if(m.type==='create'&&Number.isInteger(m.id)&&(catalog[m.id]||m.id===murderCase.id)){
  await db.prepare('DELETE FROM rooms WHERE expires < ?').bind(now).run()
  const code=key().slice(0,6).toUpperCase()
  const r={born:now,points:0,avatar:m.avatar===1?1:0,id:m.id,code,solo:m.solo===true,index:0,keys:[key()],ready:[false,false],solved:false,hints:0,notes:[]}
  if(m.id===murderCase.id){r.caseMode=MURDER_MODE;r.storyState=murderInitial()}
  await db.prepare('INSERT INTO rooms VALUES (?,?,0,?)').bind(code,JSON.stringify(r),now+ttl).run()
  return view(r,0,0)
 }
 const code=String(m.code).trim().toUpperCase()
 for(let attempt=0;attempt<5;attempt++){
  const row=await db.prepare('SELECT state,version FROM rooms WHERE code=? AND expires>?').bind(code,now).first()
  if(!row)return fail('Room expired or code incorrect.')
  const r=JSON.parse(row.state),v=row.version
  let noteReceipt=null
  let i=r.keys.indexOf(m.key)
  if(i<0&&m.type==='join'&&!m.key&&!r.solo&&r.keys.length===1){i=1;r.keys.push(key())}
  else if(i<0)return fail('Seats reserved. Check your room code.')
  else if(m.type==='switch-case'){
   if(i!==0)return fail('Only the host can change the investigation.')
   if(!Number.isInteger(m.id)||!catalog[m.id]||m.caseEpoch!==(r.caseEpoch||0)||m.id===r.id)return fail('Choose another case from the current room.')
   changeCase(r,m.id,murderInitial)
  }else if(!['join','sync','walk','vehicle-enter','vehicle-exit'].includes(m.type)&&(m.caseEpoch??0)!==(r.caseEpoch||0))return fail('Case changed. Reopen the case file.')
  else if(m.type==='note'){
   const hasId=Object.hasOwn(m,'noteId')
   if(typeof m.text!=='string'||!m.text.trim()||!Number.isInteger(m.index)||m.index<0||m.index>3)return fail('Enter a valid note and retry.')
   if(hasId&&(typeof m.noteId!=='string'||!noteIdPattern.test(m.noteId)||m.text.trim().length>500))return fail('Invalid note request. Keep your draft and retry.')
   const text=m.text.trim().slice(0,500)
   let digest=null
   if(hasId){
    digest=await noteDigest(text)
    // Only an authenticated caller's own exact ID/content may be replayed.
    // An already-accepted request can be acknowledged after act advancement;
    // a fresh stale request must never be claimed as an accepted note.
    if(r.noteReceipts!==undefined&&!Array.isArray(r.noteReceipts))return fail('Note receipts unavailable. Keep your draft.')
    const prior=(r.noteReceipts||[]).find(n=>n.seat===i&&n.id===m.noteId)
    if(prior){
     if(prior.digest!==digest)return fail('This note identifier belongs to a different draft. Keep your draft.')
     return {...view(r,i,v),noteReceipt:{id:m.noteId,accepted:true}}
    }
   }
   if(m.index!==r.index)return fail('The act changed before this note was saved. Please retry.')
   if(hasId){
    if((r.noteReceipts||[]).filter(n=>n.seat===i).length>=NOTE_RECEIPTS_PER_SEAT)return fail('This seat has reached the room’s note receipt limit. Keep your draft.')
    r.noteReceipts??=[];r.noteReceipts.push({seat:i,id:m.noteId,digest})
    noteReceipt={id:m.noteId,accepted:true}
   }
   r.notes.push((i?'B':'A')+' · '+text);r.notes=r.notes.slice(-60)
  }else if(m.type==='sync'&&m.version===v)return {type:'same'}
  else if(m.type==='join'||m.index!==r.index||m.type==='sync')return view(r,i,v)
  else if(m.type==='walk'&&Array.isArray(m.pos)&&[4,5].includes(m.pos.length)&&m.pos.every(x=>Number.isFinite(x)&&Math.abs(x)<240)){
   r.pos??=[null,null];r.pos[i]=m.pos
  }else if(r.caseMode===MURDER_MODE){
   const result=applyMurderAction(r,i,m)
   if(result.error)return fail(result.error)
   if(!result.changed)return view(r,i,v)
  }else if(m.type==='find'&&spots(r,i,r.index).some(s=>s.id===m.spot&&!s.found)){
   r.found??=[];r.found.push(m.spot);r.points=(r.points||0)+5
   r.foundMeta??={};r.foundMeta[r.index]??={};r.foundMeta[r.index][m.spot]={at:Date.now(),by:i}
  }else if(m.type==='interview'||m.type==='challenge'){
   if(r.solved||typeof m.topic!=='string'||m.topic.length>60)return fail('This interview is not available.')
   const t=topics(r,r.index).find(t=>t.id===m.topic&&accessible(r,i,t))
   if(!t)return fail('This interview is not available.')
   const prior=topicStatus(r,r.index,t.id)
   if(m.type==='interview'){
    if(prior?.heard)return view(r,i,v)
   }else{
    if(!prior?.heard)return fail('Speak with the witness before presenting evidence.')
    if(prior.challenged)return view(r,i,v)
    const e=typeof m.evidence==='string'&&m.evidence.length<=16?foundEvidence(r,i,r.index).find(x=>x.id===m.evidence):null
    if(!e||e.seat!==t.seat||e.id!==`${t.seat}:${t.evidenceLine}`)return fail('That record does not directly resolve this statement. Compare the details and try another piece of evidence.')
   }
   r.interviews??={};r.interviews[r.index]??={}
   r.interviews[r.index][t.id]=m.type==='interview'?{heard:true,challenged:false,heardAt:Date.now()}:{...prior,heard:true,challenged:true,challengedAt:Date.now()}
   if(m.type==='challenge')r.points=(r.points||0)+15
  }else if(m.type==='hint'&&!r.solved&&m.count===r.hints)r.hints=Math.min(3,r.hints+1)
  else if(m.type==='answer'&&!r.solved){
   if(!r.solo&&r.keys.length!==2)return fail('Invite a partner first, or start a solo case.')
   if(evidenceProgress(r,r.index).leadsLeft>0)return fail('File the minimum evidence for this act first.')
   const a=catalog[r.id].acts[r.index]
   if(!Array.isArray(m.values)||m.values.length!==a.answers.length||!a.answers.every((xs,j)=>typeof m.values[j]==='string'&&norm(xs.join(' '))===norm(m.values[j])))return fail('That theory leaves a contradiction. Try another combination.')
   r.points=(r.points||0)+100-15*r.hints;r.solved=true
  }else if(m.type==='next'&&r.solved&&r.index<3){
   r.ready[i]=true
   if(r.solo||r.ready.every(Boolean)){r.index++;r.found=[];r.hints=0;r.solved=false;r.ready=[false,false]}
  }else return view(r,i,v)
  const res=await db.prepare('UPDATE rooms SET state=?,version=version+1,expires=? WHERE code=? AND version=?').bind(JSON.stringify(r),now+ttl,code,v).run()
  if(res.meta.changes){const room=view(r,i,v+1);return noteReceipt?{...room,noteReceipt}:room}
 }
 return fail('Partner updated this page. Please try again.')
}
export default {async fetch(request,env){
 const path=new URL(request.url).pathname
 if(path==='/sync'&&request.headers.get('Upgrade')?.toLowerCase()==='websocket'){
  const [client,socket]=Object.values(new WebSocketPair())
  socket.accept()
  socket.addEventListener('message',async e=>{
   try{if(e.data.length>8192)return socket.close();const m=JSON.parse(e.data)
   if(['sync','walk'].includes(m.type))socket.send(JSON.stringify(await processAction(env.DB,m)))}catch{socket.close()}
  })
  return new Response(null,{status:101,webSocket:client})
 }
 if(path==='/action'&&request.method==='POST'){
  const raw=await request.text()
  if(raw.length>8192)return new Response(null,{status:413})
  return Response.json(await processAction(env.DB,JSON.parse(raw)),{headers:{'cache-control':'no-store'}})
 }
 if(Object.hasOwn(files,path)&&path.endsWith('.mp3')){
  const bytes=Uint8Array.from(atob(files[path]),c=>c.charCodeAt(0))
  return new Response(bytes,{headers:{'Content-Type':'audio/mpeg','Cache-Control':'public, max-age=86400','Content-Length':String(bytes.length)}})
 }
 if(path==='/credits.txt')return new Response(files[path])
 if(Object.hasOwn(files,path))return new Response(files[path],{headers:{'content-type':(path==='/'||path==='/updates')?'text/html; charset=utf-8':'text/javascript; charset=utf-8'}})
 return new Response('Missing',{status:404})
}}
