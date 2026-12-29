// Public transport boundary: only typed, bounded, action-specific message fields.
export const codePattern=/^[A-HJ-NP-Z2-9]{6}$/;
export const credentialPattern=/^[A-Za-z0-9_-]{43}$/;
export const digestPattern=/^[a-f0-9]{64}$/;
export const validSeatClaim=x=>typeof x==='string'&&credentialPattern.test(x)&&Buffer.from(x,'base64url').length===32&&Buffer.from(x,'base64url').toString('base64url')===x;
const id=x=>typeof x==='string'&&/^[a-zA-Z0-9_:-]{1,64}$/.test(x);
const int=(x,a,b)=>Number.isInteger(x)&&x>=a&&x<=b;
const str=(x,n)=>typeof x==='string'&&x.length>=1&&x.length<=n;
const stringList=(x,n,len=64)=>Array.isArray(x)&&x.length>=1&&x.length<=n&&x.every(v=>str(v,len));
const uniqueIds=(x,n)=>stringList(x,n)&&x.every(id)&&new Set(x).size===x.length;
const fields={watch:['op','value','rev'],board:['items','present'],field:['recordId','step','marks','photo'],'switch-case':['id'],menu:[],create:['id','avatar','solo','createClaim'],join:['joinClaim'],sync:['fieldRev','watchRev'],walk:['pos','moveSeq','fieldRev','watchRev'],'vehicle-enter':['vehicle','pos','moveSeq'],'vehicle-exit':['vehicle','pos','park','moveSeq'],find:['spot'],interview:['topic'],challenge:['topic','evidence'],hint:['count'],answer:['values'],next:[],note:['text','noteId'],'murder-examine':['recordId','area','marker','person'],'murder-record':['recordId','detail'],'murder-share':['recordId'],'murder-connect':['conclusionId','recordIds'],'murder-reconstruct':['recordIds','start','end','entry','exit','badge'],'murder-hint':[],'murder-vote':['suspect','motive','falseAlibi','proofIds']};
const base=new Set(['type','caseEpoch','index','code','key','version']);
const bad=error=>({ok:false,error});
export function validateGameAction(input){
 if(!input||typeof input!=='object'||Array.isArray(input)||typeof input.type!=='string'||!Object.hasOwn(fields,input.type))return bad('Unknown or invalid room action.');
 const m={...input},t=m.type;
 if(Object.keys(m).some(k=>!base.has(k)&&!fields[t].includes(k)))return bad('Invalid room action fields.');
 if(m.watchRev!==undefined&&!int(m.watchRev,0,2147483646))return bad('Invalid watch revision.')
 if(m.fieldRev!==undefined&&!int(m.fieldRev,0,2147483646))return bad('Invalid field revision.')
 if(m.caseEpoch!==undefined&&!int(m.caseEpoch,0,2147483646))return bad('Invalid case revision.')
 if(m.index!==undefined&&!int(m.index,-1,3))return bad('Invalid case position.');
 if(m.version!==undefined&&!int(m.version,0,2147483646))return bad('Invalid room revision.');
 if(t==='menu')return {ok:true,value:{type:'menu'}};
 if(t==='create'){
  if(!int(m.id,0,14)||(m.avatar!==undefined&&!int(m.avatar,0,1))||typeof m.solo!=='boolean')return bad('Choose a valid investigation.');
  if(!validSeatClaim(m.createClaim))return bad('Refresh this game to securely open a recoverable shared room.');
  return {ok:true,value:{type:t,id:m.id,avatar:m.avatar??0,solo:m.solo,createClaim:m.createClaim}};
 }
 if(typeof m.code!=='string'||m.code.length>12)return bad('Enter a valid room code.');
 m.code=m.code.trim().toUpperCase();if(!codePattern.test(m.code))return bad('Enter a valid room code.');
 if(t==='join'){
  const hasKey=Object.hasOwn(m,'key'),hasClaim=Object.hasOwn(m,'joinClaim');
  if(hasKey===hasClaim)return bad('Use an existing seat credential or a fresh recoverable join claim.');
  if(hasClaim&&!validSeatClaim(m.joinClaim))return bad('Refresh this game to securely join a recoverable shared room.');
  if(hasKey&&(typeof m.key!=='string'||!credentialPattern.test(m.key)))return bad('A valid seat credential is required.');
 }else if(typeof m.key!=='string'||!credentialPattern.test(m.key))return bad('A valid seat credential is required.');
 if(!['join','sync'].includes(t)&&!int(m.index,0,3))return bad('Choose an active case position.');
 switch(t){
  case 'board':
   if(!uniqueIds(m.items,2)||typeof m.present!=='boolean')return bad('Invalid board change.')
   break;
  case 'watch':
   if(!id(m.op)||!int(m.rev,0,2147483646)||typeof m.value!=='string'||!/^[0-9a-zA-Z]{0,16}$/.test(m.value))return bad('Invalid watch action.')
   break;
  case 'field':
   if(!id(m.recordId)||!int(m.step,0,2)||!Array.isArray(m.marks)||m.marks.length>7||!m.marks.every(n=>int(n,0,6))||
    m.photo!==undefined&&(!str(m.photo,6200)||!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(m.photo)))return bad('Invalid field observation.')
   break;
  case 'switch-case':if(!int(m.id,0,14))return bad('Invalid case.');break;
  case 'walk':case 'vehicle-enter':case 'vehicle-exit':
   if(!int(m.moveSeq,0,2147483646)||!Array.isArray(m.pos)||![4,5].includes(m.pos.length)||!m.pos.every(x=>typeof x==='number'&&Number.isFinite(x)&&Math.abs(x)<240)||!int(m.pos[0],-1,16)||(m.pos.length===5&&!int(m.pos[4],0,3)))return bad('Invalid movement update.');
   if(t!=='walk'&&(!int(m.vehicle,1,3)||m.pos.length!==5||m.pos[0]!==-1||m.pos[4]!==0))return bad('Invalid shared vehicle action.');
   if(t==='vehicle-exit'&&(!Array.isArray(m.park)||m.park.length!==3||!m.park.every(x=>typeof x==='number'&&Number.isFinite(x)&&Math.abs(x)<240)))return bad('Invalid parked vehicle pose.');
   break;
  case 'find':if(!int(m.spot,0,11))return bad('Invalid evidence marker.');break;
  case 'interview':if(!id(m.topic))return bad('Invalid witness topic.');break;
  case 'challenge':if(!id(m.topic)||!str(m.evidence,16))return bad('Invalid witness evidence.');break;
  case 'hint':if(!int(m.count,0,3))return bad('Invalid hint position.');break;
  case 'answer':if(!stringList(m.values,8,512))return bad('Invalid theory.');break;
  case 'note':if(!str(m.text,500)||!m.text.trim()||typeof m.noteId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(m.noteId))return bad('Keep your draft and supply a valid note identifier.');break;
  case 'murder-examine':if(!id(m.recordId)||!int(m.area,0,13)||((m.marker!==undefined)===(m.person!==undefined))||(m.marker!==undefined&&!int(m.marker,0,3))||(m.person!==undefined&&!id(m.person)))return bad('Invalid scene source.');break;
  case 'murder-record':if(!id(m.recordId)||!id(m.detail))return bad('Invalid observation.');break;
  case 'murder-share':if(!id(m.recordId))return bad('Invalid record.');break;
  case 'murder-connect':if(!id(m.conclusionId)||!uniqueIds(m.recordIds,8))return bad('Invalid evidence comparison.');break;
  case 'murder-reconstruct':if(!uniqueIds(m.recordIds,8)||!['start','end','entry','exit'].every(k=>typeof m[k]==='string'&&/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(m[k]))||!str(m.badge,32))return bad('Invalid reconstruction.');break;
  case 'murder-vote':if(!id(m.suspect)||!id(m.motive)||!id(m.falseAlibi)||!uniqueIds(m.proofIds,10))return bad('Invalid accusation.');break;
 }
 return {ok:true,value:m};
}
