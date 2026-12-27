// Authenticated two-seat room comms. No media, microphone, transcription or
// external service. Caller MUST authenticate room + credential and provide seat.
import {createHash} from 'node:crypto';
import {codePattern,credentialPattern} from './game-request.mjs';
export const ROOM_COMMS_TYPES=Object.freeze(['room-comms-sync','room-chat-send','room-voice-join','room-voice-leave','room-voice-touch','room-voice-signal']);
export const COMMS_LIMITS=Object.freeze({textCodePoints:400,textBytes:1600,history:100,receiptPerSeat:512,textWindowMs:10000,textRate:8,voiceTtlMs:75000,voiceRenewMs:40000,retiredPerSeat:256,joinWindowMs:60000,joinRate:6,signalTtlMs:30000,maxSignalEvents:66,maxSignalBytes:65536,maxCandidatesPerSeat:32,maxSdp:16384,maxCandidate:2048});
const L=COMMS_LIMITS,ID=/^[A-Za-z0-9_-]{8,80}$/,CONTROL=/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u,seatOk=v=>v===0||v===1,idOk=v=>typeof v==='string'&&ID.test(v),int=(v,max=2147483646)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
const digest=value=>createHash('sha256').update(value,'utf8').digest('hex'),digestOk=v=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v),msgId=n=>'msg-'+n.toString(36).padStart(8,'0'),sigId=n=>'sig-'+n.toString(36).padStart(8,'0');
const bad=error=>({ok:false,error}),failed=error=>({error,changed:false});
export const isRoomCommsType=type=>ROOM_COMMS_TYPES.includes(type);
export function normalizeChatText(value){if(typeof value!=='string'||value.length>800)return null;const text=value.replace(/\r\n?/g,'\n').trim();return text&&!CONTROL.test(text)&&Array.from(text).length<=L.textCodePoints&&Buffer.byteLength(text,'utf8')<=L.textBytes?text:null;}
const plain=o=>!!o&&typeof o==='object'&&!Array.isArray(o);
const exact=(o,keys)=>plain(o)&&Object.keys(o).every(k=>keys.includes(k));
export function normalizeVoiceSignal(v){
 if(!plain(v))return null;
 if(v.type==='offer'||v.type==='answer')return exact(v,['type','sdp'])&&typeof v.sdp==='string'&&v.sdp.length>0&&v.sdp.length<=L.maxSdp&&Buffer.byteLength(v.sdp,'utf8')<=L.maxSdp?{type:v.type,sdp:v.sdp}:null;
 if(v.type!=='candidate'||!exact(v,['type','candidate'])||!exact(v.candidate,['candidate','sdpMid','sdpMLineIndex','usernameFragment']))return null;
 const c=v.candidate;if(typeof c.candidate!=='string'||c.candidate.length>L.maxCandidate||Buffer.byteLength(c.candidate,'utf8')>L.maxCandidate)return null;
 if(c.sdpMid!==null&&c.sdpMid!==undefined&&(typeof c.sdpMid!=='string'||c.sdpMid.length>128))return null;
 if(c.sdpMLineIndex!==null&&c.sdpMLineIndex!==undefined&&!int(c.sdpMLineIndex,32))return null;
 if(c.usernameFragment!==null&&c.usernameFragment!==undefined&&(typeof c.usernameFragment!=='string'||c.usernameFragment.length>256))return null;
 return {type:'candidate',candidate:{candidate:c.candidate,sdpMid:c.sdpMid??null,sdpMLineIndex:c.sdpMLineIndex??null,...(c.usernameFragment?{usernameFragment:c.usernameFragment}:{})}};
}
const fields={'room-comms-sync':['afterText','afterSignal','voiceSessionId'],'room-chat-send':['clientId','text'],'room-voice-join':['sessionId'],'room-voice-leave':['sessionId'],'room-voice-touch':['sessionId'],'room-voice-signal':['sessionId','peerSessionId','signal']};
export function validateRoomCommsAction(input){
 if(!plain(input)||!isRoomCommsType(input.type)||!exact(input,['type','code','key','index','version',...fields[input.type]]))return bad('Invalid room communication action.');
 const m={...input};if(typeof m.code!=='string'||m.code.length>12)return bad('Invalid room communication identity.');m.code=m.code.trim().toUpperCase();if(!codePattern.test(m.code)||typeof m.key!=='string'||!credentialPattern.test(m.key))return bad('A valid room seat credential is required.');
 if(m.index!==undefined&&(!Number.isInteger(m.index)||m.index< -1||m.index>3)||m.version!==undefined&&!int(m.version))return bad('Invalid room revision.');
 if(m.type==='room-comms-sync'){if(m.afterText!==undefined&&!int(m.afterText)||m.afterSignal!==undefined&&!int(m.afterSignal)||m.voiceSessionId!==undefined&&!idOk(m.voiceSessionId))return bad('Invalid communication cursor.');m.afterText??=0;m.afterSignal??=0;}
 else if(m.type==='room-chat-send'){const text=normalizeChatText(m.text);if(!idOk(m.clientId)||!text)return bad('Enter a message of 1–400 characters.');m.text=text;}
 else {if(!idOk(m.sessionId))return bad('Invalid peer audio session.');if(m.type==='room-voice-signal'){const signal=normalizeVoiceSignal(m.signal);if(!idOk(m.peerSessionId)||m.peerSessionId===m.sessionId||!signal)return bad('Invalid peer audio signal.');m.signal=signal;}}
 return {ok:true,value:m};
}
const fresh=()=>({v:1,textSeq:0,signalSeq:0,presenceRev:1,messages:[],receipts:[[],[]],textRate:[[],[]],voice:[null,null],retired:[[],[]],joinRate:[[],[]],signals:[],sent:[[],[]]});
function validState(s){
 if(!plain(s)||s.v!==1||!int(s.textSeq)||!int(s.signalSeq)||!int(s.presenceRev)||s.presenceRev<1)return false;
 const pair=(a,fn)=>Array.isArray(a)&&a.length===2&&a.every(fn),bounded=(a,n,fn)=>Array.isArray(a)&&a.length<=n&&a.every(fn),time=x=>Number.isSafeInteger(x)&&x>=0,receipt=x=>Array.isArray(x)&&x.length===3&&idOk(x[0])&&digestOk(x[1])&&int(x[2]),message=x=>plain(x)&&idOk(x.clientId)&&seatOk(x.seat)&&int(x.seq)&&normalizeChatText(x.text)===x.text&&x.id===msgId(x.seq),session=x=>x===null||plain(x)&&idOk(x.id)&&time(x.expiresAt),signal=x=>plain(x)&&int(x.seq)&&seatOk(x.fromSeat)&&idOk(x.fromSessionId)&&idOk(x.targetSessionId)&&time(x.expiresAt)&&!!normalizeVoiceSignal(x.signal)&&x.id===sigId(x.seq),sent=x=>plain(x)&&digestOk(x.hash)&&['offer','answer','candidate'].includes(x.type);
 return bounded(s.messages,L.history,message)&&pair(s.receipts,a=>bounded(a,L.receiptPerSeat,receipt))&&pair(s.textRate,a=>bounded(a,L.textRate,time))&&pair(s.voice,session)&&pair(s.retired,a=>bounded(a,L.retiredPerSeat,idOk))&&pair(s.joinRate,a=>bounded(a,L.joinRate,time))&&bounded(s.signals,L.maxSignalEvents,signal)&&pair(s.sent,a=>bounded(a,L.maxCandidatesPerSeat+1,sent));
}
const active=(s,i,now)=>s.voice[i]?.expiresAt>now?s.voice[i]:null;
function retire(s,i,id){if(!s.retired[i].includes(id)&&s.retired[i].length<L.retiredPerSeat)s.retired[i].push(id);}
function removeVoice(s,i){const old=s.voice[i];if(!old)return false;retire(s,i,old.id);s.voice[i]=null;s.presenceRev++;s.signals=s.signals.filter(e=>e.fromSessionId!==old.id&&e.targetSessionId!==old.id);s.sent=[[],[]];return true;}
function prune(s,now){let changed=false;for(const i of [0,1])if(s.voice[i]&&s.voice[i].expiresAt<=now){removeVoice(s,i);changed=true;}const signals=s.signals.filter(e=>e.expiresAt>now&&active(s,e.fromSeat,now)?.id===e.fromSessionId&&active(s,1-e.fromSeat,now)?.id===e.targetSessionId);if(signals.length!==s.signals.length){s.signals=signals;changed=true;}return changed;}
function renew(s,i,now){const member=active(s,i,now);if(member&&member.expiresAt-now<=L.voiceRenewMs){member.expiresAt=now+L.voiceTtlMs;return true;}return false;}
const charge=(list,now,window,cap)=>{const recent=list.filter(t=>t>now-window);if(recent.length>=cap)return null;return [...recent,now]};
const readState=(r)=>r.comms===undefined?fresh():validState(r.comms)?structuredClone(r.comms):null;
function eligibleRoom(r,i){return r&&r.solo===false&&seatOk(i)&&Array.isArray(r.keys)&&r.keys.length>i&&r.keys.length<=2;}
// Pure room-domain action: only `r.comms` may change. No clue/score/notes/vehicle
// fields, no target credential/room accepted. Do not call before authentication.
export function applyRoomComms(r,i,m,now){
 if(!eligibleRoom(r,i)||!Number.isSafeInteger(now)||now<0||!isRoomCommsType(m?.type))return failed('Communication is available in authenticated shared rooms only.');
 const s=readState(r);if(!s)return failed('Room communication is temporarily unavailable.');let changed=prune(s,now),receipt=null,voiceRejected=null;
 if(m.type==='room-comms-sync'){
  if(m.voiceSessionId){if(active(s,i,now)?.id===m.voiceSessionId)changed=renew(s,i,now)||changed;else voiceRejected=m.voiceSessionId;}
 }else if(m.type==='room-chat-send'){
  const text=normalizeChatText(m.text);if(!text||!idOk(m.clientId))return failed('Enter a message of 1–400 characters.');const hash=digest(text),prior=s.receipts[i].find(x=>x[0]===m.clientId);
  if(prior){if(prior[1]!==hash)return failed('This message identifier belongs to a different draft.');receipt={id:msgId(prior[2]),clientId:m.clientId,seat:i,seq:prior[2],text};}
  else {const recent=charge(s.textRate[i],now,L.textWindowMs,L.textRate);if(!recent)return failed('Too many messages. Try again in a moment.');if(s.receipts[i].length>=L.receiptPerSeat||s.textSeq>=2147483645)return failed('This room has reached its message limit. Open a new shared room for more messages.');s.textRate[i]=recent;const seq=++s.textSeq;receipt={id:msgId(seq),clientId:m.clientId,seat:i,seq,text};s.messages.push(receipt);s.messages=s.messages.slice(-L.history);s.receipts[i].push([m.clientId,hash,seq]);changed=true;}
 }else if(m.type==='room-voice-join'){
  if(!idOk(m.sessionId)||s.retired[i].includes(m.sessionId)||s.voice[1-i]?.id===m.sessionId)return failed('That audio session is not available. Join again.');
  if(active(s,i,now)?.id!==m.sessionId){if(s.retired[i].length>=L.retiredPerSeat-1)return failed('This room has reached its voice session limit. Open a new shared room.');const recent=charge(s.joinRate[i],now,L.joinWindowMs,L.joinRate);if(!recent)return failed('Too many voice joins. Try again shortly.');removeVoice(s,i);s.joinRate[i]=recent;s.voice[i]={id:m.sessionId,expiresAt:now+L.voiceTtlMs};s.presenceRev++;changed=true;}
 }else if(m.type==='room-voice-leave'){
  if(!idOk(m.sessionId))return failed('Invalid peer audio session.');
  if(s.voice[i]?.id===m.sessionId)changed=removeVoice(s,i)||changed;
  else if(!s.retired[i].includes(m.sessionId)){if(s.retired[i].length>=L.retiredPerSeat-1)return failed('This room has reached its voice session limit.');retire(s,i,m.sessionId);changed=true;}
 }else if(m.type==='room-voice-touch'){
  if(!idOk(m.sessionId))return failed('Invalid peer audio session.');if(active(s,i,now)?.id!==m.sessionId)voiceRejected=m.sessionId;else changed=renew(s,i,now)||changed;
 }else if(m.type==='room-voice-signal'){
  const signal=normalizeVoiceSignal(m.signal),own=active(s,i,now),other=active(s,1-i,now);if(!signal||!own||!other||own.id!==m.sessionId||other.id!==m.peerSessionId)return failed('The peer audio session has ended. Join again.');
  if(signal.type==='offer'&&i!==0||signal.type==='answer'&&i!==1)return failed('Invalid peer audio negotiation order.');
  const hash=digest(JSON.stringify([own.id,other.id,signal]));const sent=s.sent[i];if(sent.some(e=>e.hash===hash)){}else {
   if(signal.type==='offer'||signal.type==='answer'){if(sent.some(e=>e.type===signal.type)||signal.type==='answer'&&!s.sent[0].some(e=>e.type==='offer'))return failed('Invalid peer audio negotiation. Join again.');}
   else if(sent.filter(e=>e.type==='candidate').length>=L.maxCandidatesPerSeat)return failed('Peer audio candidate limit reached. Join again.');
   const size=Buffer.byteLength(JSON.stringify(signal),'utf8'),queued=s.signals.reduce((n,e)=>n+Buffer.byteLength(JSON.stringify(e.signal),'utf8'),0);if(s.signals.length>=L.maxSignalEvents||size+queued>L.maxSignalBytes||s.signalSeq>=2147483645)return failed('Peer audio signaling limit reached. Join again.');
   const seq=++s.signalSeq;s.signals.push({id:sigId(seq),seq,fromSeat:i,fromSessionId:own.id,targetSessionId:other.id,signal,expiresAt:now+L.signalTtlMs});s.sent[i].push({hash,type:signal.type});changed=renew(s,i,now)||true;
  }
 }
 if(changed)r.comms=s;
 return {changed,receipt,voiceRejected};
}
// Same authenticated seat that called applyRoomComms. Never projects another
// room, room credential, game state, text receipt digests, or outgoing signals.
export function roomCommsView(r,i,m,now,result={}){
 if(!eligibleRoom(r,i))return {type:'error',error:'Communication is available in shared rooms only.'};const s=readState(r);if(!s)return {type:'error',error:'Room communication is temporarily unavailable.'};
 const room=r.code,events=[],members=[0,1].flatMap(seat=>{const v=active(s,seat,now);return v?[{seat,sessionId:v.id}]:[]});
 // If no state mutation persisted an expiry yet, virtual presence revision still
 // advances deterministically for this projection. An authenticated sync prunes.
 const effectiveRevision=s.presenceRev+[0,1].filter(seat=>s.voice[seat]&&!active(s,seat,now)).length;
 if(m.type==='room-comms-sync'){
  const afterText=int(m.afterText)?m.afterText:0,afterSignal=int(m.afterSignal)?m.afterSignal:0;
  const messages=s.messages.filter(e=>e.seq>afterText);if(messages.length||afterText===0)events.push({type:'room-chat-snapshot',room,messages});
  events.push({type:'room-voice-presence',room,revision:effectiveRevision,members});
  const own=active(s,i,now),other=active(s,1-i,now);
  if(own&&other&&m.voiceSessionId===own.id)for(const e of s.signals)if(e.seq>afterSignal&&e.fromSeat===1-i&&e.fromSessionId===other.id&&e.targetSessionId===own.id&&e.expiresAt>now)events.push({type:'room-voice-signal',room,id:e.id,fromSeat:e.fromSeat,fromSessionId:e.fromSessionId,targetSessionId:e.targetSessionId,signal:e.signal});
 }else if(m.type==='room-chat-send'&&result.receipt)events.push({type:'room-chat-message',room,message:result.receipt});
 else if(m.type.startsWith('room-voice-'))events.push({type:'room-voice-presence',room,revision:effectiveRevision,members});
 if(result.voiceRejected)events.push({type:'room-voice-rejected',room,sessionId:result.voiceRejected});
 // Only poll responses advance cursors: a send/leave response cannot skip a
 // concurrently delivered text or inbound signal. Poll client serializes cursors.
 return {type:'room-comms',room,events,...(m.type==='room-comms-sync'?{afterText:s.textSeq,afterSignal:s.signalSeq}:{} )};
}

// Text-only release gate. Voice actions are categorically not enabled until
// separate owner-approved device verification and backend integration.
export const isRoomTextType=type=>type==='room-comms-sync'||type==='room-chat-send';
export function validateRoomTextAction(input){
 if(!isRoomTextType(input?.type)||input.type==='room-comms-sync'&&(Object.hasOwn(input,'voiceSessionId')||Object.hasOwn(input,'afterSignal')))return bad('Voice is not available in this release.');const checked=validateRoomCommsAction(input);if(checked.ok&&checked.value.type==='room-comms-sync')delete checked.value.afterSignal;return checked;
}
export function applyRoomText(r,i,m,now){if(!isRoomTextType(m?.type)||m.voiceSessionId!==undefined)return failed('Voice is not available in this release.');return applyRoomComms(r,i,m,now);}
export function roomTextView(r,i,m,now,result={}){const v=roomCommsView(r,i,m,now,result);if(v.type!=='room-comms')return v;return {type:v.type,room:v.room,events:v.events.filter(e=>e.type==='room-chat-snapshot'||e.type==='room-chat-message'),...(v.afterText!==undefined?{afterText:v.afterText}:{})};}
