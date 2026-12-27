// A pending credential is generated and persisted BEFORE a real room request.
// Native tab storage is the identity; durable last-pending is optional and
// may only be used via an explicit manual recovery action, never auto-join.
const codePattern=/^[A-HJ-NP-Z2-9]{6}$/
const claimPattern=/^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/
const key='after-hours.online.pending.v1',lastKey='onlinePendingLast'
const MAX=16,TTL=15*60*1000
const validCase=id=>Number.isInteger(id)&&id>=0&&id<=12
const validAvatar=x=>x===0||x===1
function secureClaim(){
 const bytes=crypto.getRandomValues(new Uint8Array(32))
 return btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')
}
const valid=r=>!!r&&typeof r==='object'&&typeof r.claim==='string'&&claimPattern.test(r.claim)&&Number.isSafeInteger(r.createdAt)&&r.createdAt>=0&&(r.type==='create'&&validCase(r.id)&&validAvatar(r.avatar)||r.type==='join'&&typeof r.code==='string'&&codePattern.test(r.code))
const scope=r=>r.type==='join'?'join:'+r.code:'create:'+r.id+':'+r.avatar
function read(storage,k){
 try{return storage?.getItem(k)??null}catch{return undefined}
}
function save(storage,k,v){
 try{const x=JSON.stringify(v);storage.setItem(k,x);return storage.getItem(k)===x}catch{return false}
}
function parseRows(raw){
 if(raw===undefined)return null;if(raw===null)return []
 try{const rows=JSON.parse(raw);return Array.isArray(rows)&&rows.length<=MAX&&rows.every(valid)&&new Set(rows.map(scope)).size===rows.length?rows:null}catch{return null}
}
function wire(r){
 return r.type==='join'?{type:'join',code:r.code,joinClaim:r.claim}:{type:'create',id:r.id,avatar:r.avatar,solo:false,createClaim:r.claim}
}
export function makePendingSeatClaims(tab,durable,{random=secureClaim,clock=Date.now}={}){
 const rows=()=>parseRows(read(tab,key))
 const now=()=>clock()
 const old=r=>!Number.isSafeInteger(now())||now()<r.createdAt||now()-r.createdAt>TTL
 function prepare(target,{recover=false}={}){
  let current=rows()
  if(current===null)return {ok:false,message:'Browser storage is unavailable or the pending-room data is damaged. No seat was reserved.'}
  const matched=current.find(r=>scope(r)===scope(target))
  if(matched){
   if(!old(matched))return {ok:true,request:wire(matched)}
   // Expiration bounds automatic reuse, NOT deletion of an ambiguous seat.
   // A lost request may have reached the server before the response was lost.
   if(!recover)return {ok:false,expired:true,message:'This pending room needs explicit recovery. Its reconnect key was retained.'}
   const refreshed={...matched,createdAt:now()}
   if(!valid(refreshed)||!save(tab,key,current.map(r=>r===matched?refreshed:r)))return {ok:false,message:'Could not save the pending reconnect key.'}
   if(durable)save(durable,lastKey,refreshed)
   return {ok:true,request:wire(refreshed)}
  }
  if(recover)return {ok:false,message:'There is no matching pending room to recover.'}
  if(current.length>=MAX)return {ok:false,message:'Too many unresolved room requests. Resume a pending room before creating another.'}
  let claim
  try{claim=random()}catch{return {ok:false,message:'Secure room credentials are unavailable. No seat was reserved.'}}
  const entry={...target,claim,createdAt:now()}
  if(!valid(entry)||current.some(r=>r.claim===entry.claim))return {ok:false,message:'Secure room credentials are unavailable. No seat was reserved.'}
  current=[...current,entry]
  if(!save(tab,key,current))return {ok:false,message:'Your browser could not save the reconnect key. No seat was reserved.'}
  if(durable)save(durable,lastKey,entry)
  return {ok:true,request:wire(entry)}
 }
 function confirm(request,reply,savePointer){
  const current=rows()
  if(!current||!request||!['join','create'].includes(request.type))return {ok:false,message:'Pending room data is unavailable; the request was retained.'}
  const entry=current.find(r=>scope(r)===scope(request)&&valid(r)&&(r.type==='join'?r.claim===request.joinClaim:r.claim===request.createClaim))
  if(!entry||reply?.type!=='room'||reply.solo!==false||!codePattern.test(reply.code)||reply.key!==entry.claim||
   (entry.type==='join'?(reply.code!==entry.code||reply.seat!==1):(reply.seat!==0||reply.id!==entry.id||reply.avatar!==entry.avatar))){
   return {ok:false,message:'The room was not confirmed; your pending reconnect key has been retained.'}
  }
  let saved=false;try{saved=typeof savePointer==='function'&&savePointer({code:reply.code,key:reply.key})===true}catch{}
  if(!saved)return {ok:false,message:'The room replied, but its reconnect key could not be saved. Your pending request was retained.'}
  // Remove only this exact pending request. A failed write is safe: replay
  // the same credential and the server will re-open the same seat/room.
  const removed=save(tab,key,current.filter(r=>r!==entry))
  if(durable){try{const last=JSON.parse(read(durable,lastKey)||'null');if(last?.claim===entry.claim)durable.removeItem(lastKey)}catch{}}
  return {ok:true,cleanup:removed}
 }
 return {
  prepareCreate(id,avatar){return validCase(id)&&validAvatar(avatar)?prepare({type:'create',id,avatar}):{ok:false,message:'Choose a valid investigation.'}},
  prepareJoin(input){const code=typeof input==='string'?input.trim().toUpperCase():'';return codePattern.test(code)?prepare({type:'join',code}):{ok:false,message:'Enter a valid room code.'}},
  recoverCreate(id,avatar){return validCase(id)&&validAvatar(avatar)?prepare({type:'create',id,avatar},{recover:true}):{ok:false,message:'Choose a valid investigation.'}},
  recoverJoin(input){const code=typeof input==='string'?input.trim().toUpperCase():'';return codePattern.test(code)?prepare({type:'join',code},{recover:true}):{ok:false,message:'Enter a valid room code.'}},
  // This must be invoked only by a deliberate "abandon pending request" action.
  // It does NOT clear existing active seat/room data.
  abandon(target){const all=rows();if(!all||!target||!['create','join'].includes(target.type))return false;const entry=all.find(r=>scope(r)===scope(target));if(!entry)return false;const removed=save(tab,key,all.filter(r=>r!==entry));if(removed&&durable){try{const last=JSON.parse(read(durable,lastKey)||'null');if(last?.claim===entry.claim)durable.removeItem(lastKey)}catch{}}return removed},
  confirm,
  pendingScopes:()=>{const all=rows();return all?.map(r=>r.type==='join'?{type:r.type,code:r.code,expired:old(r)}:{type:r.type,id:r.id,avatar:r.avatar,expired:old(r)})??[]},
  lastPendingScope(){let entry;try{entry=JSON.parse(read(durable,lastKey)||'null')}catch{return null}if(!valid(entry))return null;return entry.type==='join'?{type:'join',code:entry.code,expired:old(entry)}:{type:'create',id:entry.id,avatar:entry.avatar,expired:old(entry)}},
  // Optional explicit recovery only. The caller must label the scope and ask
  // the user to select the pending room (never invoke on ordinary page load).
  restoreLastPending(){let entry;try{entry=JSON.parse(read(durable,lastKey)||'null')}catch{return {ok:false,message:'No recoverable pending request.'}}
   if(!valid(entry))return {ok:false,message:'No recoverable pending request.'}
   const current=rows();if(!current||current.length>=MAX)return {ok:false,message:'Cannot recover pending room in this tab.'}
   const same=current.find(r=>scope(r)===scope(entry))
   if(same&&same.claim!==entry.claim)return {ok:false,message:'This tab already has a different pending request for that room.'}
   const refreshed={...entry,createdAt:now()};if(!valid(refreshed)||!save(tab,key,same?current.map(r=>r===same?refreshed:r):[...current,refreshed]))return {ok:false,message:'Browser storage is unavailable.'}
   if(durable)save(durable,lastKey,refreshed)
   return {ok:true,request:wire(refreshed)}
  }
 }
}
