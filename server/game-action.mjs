import {applyWatch,freshWatch,watchView} from '../play/watch-rules.mjs'
import {changeDesk} from './desk.mjs'
import {caseMenu,changeCase} from './case-library.mjs'
import {isRoomTextType,validateRoomTextAction,applyRoomText,roomTextView} from './room-comms.mjs';
import {withMurderReasoningHint} from './reasoning-hints.mjs';
// Transport-neutral authoritative room service. No DB client at module load.
import {randomBytes,randomInt,createHash,timingSafeEqual} from 'node:crypto';
import {catalog,murderCase,MURDER_MODE,murderInitial,applyMurderAction,noteIdPattern,noteDigest,ttl,NOTE_RECEIPTS_PER_SEAT,fail,norm,spots,evidenceProgress,topics,accessible,topicStatus,foundEvidence,view} from './game-rules.mjs';
import {freshVehicles,vehicleProjection,applyVehicleAction} from './game-vehicles.mjs';
import {validateGameAction,credentialPattern,codePattern,digestPattern} from './game-request.mjs';
const ALPHABET='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const randomRoomCode=()=>Array.from({length:6},()=>ALPHABET[randomInt(ALPHABET.length)]).join('');
export const randomSeatCredential=()=>randomBytes(32).toString('base64url');
// Stable invitation from a high-entropy *private* precommitted host credential.
// Only six base32 invite characters are public; the 256-bit credential remains
// a bearer token and the database retains its SHA-256 digest, never plaintext.
export function claimRoomCode(claim,salt){
 const digest=createHash('sha256').update('after-hours-create-v1\0').update(claim).update('\0'+salt).digest();
 let bits=digest.readUInt32BE(0)>>>2;
 let out='';for(let i=0;i<6;i++){out=ALPHABET[bits&31]+out;bits>>>=5;}return out;
}
export const hashCredential=token=>createHash('sha256').update(token,'utf8').digest('hex');
const sameDigest=(a,b)=>digestPattern.test(a)&&digestPattern.test(b)&&timingSafeEqual(Buffer.from(a,'hex'),Buffer.from(b,'hex'));
const projectRoom=(r,i,version,credential)=>({...view(r,i,version),key:credential,moveSeq:r.moveSeq?.[i]??-1,...vehicleProjection(r,i)});
function validStoredRoom(r,code,version){
 return r&&typeof r==='object'&&r.code===code&&Number.isSafeInteger(version)&&version>=0&&version<2147483647&&
  Array.isArray(r.keys)&&r.keys.length>=1&&r.keys.length<=2&&r.keys.every(k=>typeof k==='string'&&digestPattern.test(k))&&new Set(r.keys).size===r.keys.length&&
  Number.isInteger(r.id)&&(catalog[r.id]||r.id===murderCase.id)&&typeof r.solo==='boolean'&&(!r.solo||r.keys.length===1)&&
  Number.isInteger(r.index)&&r.index>=0&&r.index<=3&&(r.id!==murderCase.id||r.index===0&&r.caseMode===MURDER_MODE&&r.storyState&&typeof r.storyState==='object');
}
export function createGameService(store,{clock=Date.now,makeClaimCode=claimRoomCode,allowSolo=false}={}){
 if(!store||!['claimCreate','load','compareAndSwap'].every(k=>typeof store[k]==='function'))throw new TypeError('Room store contract required');
async function processAction(input){
 const validation=isRoomTextType(input?.type)?validateRoomTextAction(input):validateGameAction(input);if(!validation.ok)return fail(validation.error);
 const m=validation.value,now=clock();
 // Avoid retransmitting the entire photo album for every movement.
 const render=(r,i,v,key)=>{
  const out=projectRoom(r,i,v,key)
  if(m.fieldRev>0&&m.fieldRev===out.fieldRev&&m.caseEpoch===out.caseEpoch)delete out.field
  if(r.watch){
   out.watchRev=r.watch.rev
   if(m.watchRev!==r.watch.rev)out.watch=watchView(r.watch)
   out.watchTime=now
  }
  return out
 }
 if(m.type==='menu')return caseMenu(catalog)
 if(m.type==='create'){
  if(m.solo&&!allowSolo)return fail('Solo investigations are saved locally on this device.');
  const credential=m.createClaim,digest=hashCredential(credential);
  // The complete bounded candidate scan and allocation is serialized by the
  // store's per-claim advisory transaction lock. Retrying cannot create an
  // orphan at a newly empty earlier salt while an existing claim lives later.
  const codes=[...new Set(Array.from({length:8},(_,salt)=>makeClaimCode(credential,salt)))];
  if(!codes.length||codes.some(code=>!codePattern.test(code)))return fail('The shared room could not be opened safely.');
  const template={born:now,points:0,avatar:m.avatar===1?1:0,id:m.id,code:codes[0],solo:m.solo===true,index:0,keys:[digest],ready:[false,false],solved:false,hints:0,notes:[],vehicles:freshVehicles(),vehicleMotionAt:[null,null,null],moveSeq:[-1,-1],movementReceipt:[null,null]};
  if(m.id===murderCase.id){template.caseMode=MURDER_MODE;template.storyState=murderInitial()}
  for(let retry=0;retry<6;retry++){
   const result=await store.claimCreate({codes,digest,state:template,version:0,expiresAt:now+ttl,now});
   if(result.status==='created'||result.status==='existing'){
    const r=result.state,v=result.version;
    if(!validStoredRoom(r,result.code,v)||!sameDigest(r.keys[0],digest))return fail('Room state is unavailable. Please create a new room.');
    if(r.id!==m.id||r.solo!==(m.solo===true)||r.avatar!==(m.avatar===1?1:0))return fail('This pending creation belongs to a different investigation.');
    return render(r,0,v,credential);
   }
   if(result.status==='capacity')return fail('All shared investigation rooms are busy. Please try again later.');
   if(result.status==='collision')return fail('A room could not be opened safely. Please try again.');
   if(result.status!=='retry')return fail('The shared room could not be opened. Please try again.');
  }
  return fail('The shared room is busy. Retry the same pending creation.');
 }
 const code=m.code;
 const requestDigest=m.key?hashCredential(m.key):null;
 for(let attempt=0;attempt<8;attempt++){
  const row=await store.load(code,now);
  if(!row)return fail('Room expired or code incorrect.');
  const r=structuredClone(row.state),v=row.version;
  if(!validStoredRoom(r,code,v))return fail('Room state is unavailable. Please create a new room.');
  let credential=m.key??null;
  let noteReceipt=null,commsResult=null
  let i=requestDigest===null?-1:r.keys.findIndex(d=>sameDigest(d,requestDigest))
  if(m.type==='join'&&m.joinClaim!==undefined){
   const claimDigest=hashCredential(m.joinClaim);
   if(r.solo||sameDigest(r.keys[0],claimDigest))return fail('Seats reserved. Check your room code.');
   if(r.keys.length===2){
    if(!sameDigest(r.keys[1],claimDigest))return fail('Seats reserved. Check your room code.');
    return render(r,1,v,m.joinClaim); // lost first response recovery, no mutation
   }
   i=1;credential=m.joinClaim;r.keys.push(claimDigest); // stored only if CAS wins
  }
  else if(i<0)return fail('Seats reserved. Check your room code.')
  else if(isRoomTextType(m.type)){commsResult=applyRoomText(r,i,m,now);if(commsResult.error)return fail(commsResult.error);if(!commsResult.changed)return roomTextView(r,i,m,now,commsResult)}
  else if(m.type==='switch-case'){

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
     return {...render(r,i,v,credential),noteReceipt:{id:m.noteId,accepted:true}}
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
  else if(m.type==='join'||m.index!==r.index||m.type==='sync')return render(r,i,v,credential)
  else if(m.type==='watch'){
   const w=r.watch??=freshWatch()
   const changed=applyWatch(w,m,i,r.pos?.[i],now,Math.random,!r.solo)
   if(changed.error)return fail(changed.error)
  }
  else if(m.type==='field'||m.type==='board'){
   const sources=new Map()
   if(m.type==='field'){
    if(r.caseMode===MURDER_MODE)for(const e of murderCase.records)if(!e.person&&Number.isInteger(e.marker))sources.set(e.id,e.id==='blue_file_label'?2:1)
   }else if(r.caseMode===MURDER_MODE){
    for(const key of Object.keys(r.storyState.records))sources.set(key,true)
   }else for(const s of spots(r,i,r.index))if(s.found)sources.set(String(s.id),true)
   const result=changeDesk(r,m,sources)
   if(result.changed&&m.type==='field')r.fieldRev=v+1
   if(result.error)return fail(result.error)
   if(!result.changed)return render(r,i,v,credential)
  }
  else if(m.type==='murder-hint'){if(r.caseMode!==MURDER_MODE)return fail('This reasoning prompt belongs to an investigation.');return withMurderReasoningHint(render(r,i,v,credential))}
  else if(['walk','vehicle-enter','vehicle-exit'].includes(m.type)){
   const result=applyVehicleAction(r,i,m,now)
   if(result.error)return fail(result.error)
   if(!result.changed)return render(r,i,v,credential)
  }else if(r.caseMode===MURDER_MODE){
   const result=applyMurderAction(r,i,m)
   if(result.error)return fail(result.error)
   if(!result.changed)return render(r,i,v,credential)
  }else if(m.type==='find'&&spots(r,i,r.index).some(s=>s.id===m.spot&&!s.found)){
   r.found??=[];r.found.push(m.spot);r.points=(r.points||0)+5
   r.foundMeta??={};r.foundMeta[r.index]??={};r.foundMeta[r.index][m.spot]={at:Date.now(),by:i}
  }else if(m.type==='interview'||m.type==='challenge'){
   if(r.solved||typeof m.topic!=='string'||m.topic.length>60)return fail('This interview is not available.')
   const t=topics(r,r.index).find(t=>t.id===m.topic&&accessible(r,i,t))
   if(!t)return fail('This interview is not available.')
   const prior=topicStatus(r,r.index,t.id)
   if(m.type==='interview'){
    if(prior?.heard)return render(r,i,v,credential)
   }else{
    if(!prior?.heard)return fail('Speak with the witness before presenting evidence.')
    if(prior.challenged)return render(r,i,v,credential)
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
  }else return render(r,i,v,credential)
  const changed=await store.compareAndSwap({code,state:r,version:v,expiresAt:now+ttl,now});
  if(changed){if(commsResult)return roomTextView(r,i,m,now,commsResult);const room=render(r,i,v+1,credential);return noteReceipt?{...room,noteReceipt}:room}
 }
 return fail('Partner updated this page. Please try again.')
}

 return {processAction};
}
