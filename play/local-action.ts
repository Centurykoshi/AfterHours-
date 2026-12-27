// Exact game processAction is generated from reviewed worker.js. This
// adapter implements only its four D1 statements using private-only
// localStorage; no network, sockets, or server sync. Web Locks serializes
// same-origin tabs so local saves are not lost to concurrent writes.
import {processAction,caseCount,progressFields,validSoloCaseExtension} from './local-rules.js'
const prefix='after-hours.local.v1.room.'
const fail=(message:string)=>({type:'error',message})
const codePattern=/^[A-F0-9]{6}$/,keyPattern=/^[a-f0-9]{32}$/
const integer=(x:any,min:number,max:number)=>Number.isSafeInteger(x)&&x>=min&&x<=max
const exactKeys=(x:any,required:string[],allowed:string[])=>x&&typeof x==='object'&&!Array.isArray(x)&&required.every(k=>Object.hasOwn(x,k))&&Object.keys(x).every(k=>allowed.includes(k))
const stateKeys=['born','points','avatar','id','code','solo','index','keys','ready','solved','hints','notes','found','interviews','pos','noteReceipts','foundMeta','caseMode','storyState','caseEpoch','savedCases','originalCase']
function validState(r:any,code:string){
 if(!exactKeys(r,['born','points','avatar','id','code','solo','index','keys','ready','solved','hints','notes'],stateKeys))return false
 if(!integer(r.born,1,Number.MAX_SAFE_INTEGER)||!integer(r.points,0,100000)||!integer(r.avatar,0,1)||!integer(r.id,0,caseCount-1)||r.code!==code||r.solo!==true||!integer(r.index,0,3)||!Array.isArray(r.keys)||r.keys.length!==1||(typeof r.keys[0]!=='string'||!keyPattern.test(r.keys[0]))||!Array.isArray(r.ready)||r.ready.length!==2||!r.ready.every(x=>typeof x==='boolean')||typeof r.solved!=='boolean'||!integer(r.hints,0,3)||!Array.isArray(r.notes)||r.notes.length>60||!r.notes.every(x=>typeof x==='string'&&x.length<=504))return false
 if(r.found!==undefined&&(!Array.isArray(r.found)||r.found.length>12||!r.found.every(x=>integer(x,0,11))||new Set(r.found).size!==r.found.length))return false
 if(r.interviews!==undefined){
  if(!r.interviews||typeof r.interviews!=='object'||Array.isArray(r.interviews)||Object.keys(r.interviews).length>4)return false
  for(const [act,topics] of Object.entries(r.interviews)){
   if(!/^[0-3]$/.test(act)||!topics||typeof topics!=='object'||Array.isArray(topics)||Object.keys(topics).length>2)return false
   for(const [id,x] of Object.entries(topics))if(!/^[a-z0-9-]{1,60}$/.test(id)||!exactKeys(x,['heard','challenged'],['heard','challenged','heardAt','challengedAt'])||x.heard!==true||typeof x.challenged!=='boolean'||(x.heardAt!==undefined&&!integer(x.heardAt,1,Number.MAX_SAFE_INTEGER))||(x.challengedAt!==undefined&&(!x.challenged||!integer(x.challengedAt,1,Number.MAX_SAFE_INTEGER))))return false
  }
 }
 if(r.noteReceipts!==undefined){
  if(!Array.isArray(r.noteReceipts)||r.noteReceipts.length>128)return false
  const ids=new Set()
  for(const n of r.noteReceipts){if(!exactKeys(n,['seat','id','digest'],['seat','id','digest'])||n.seat!==0||typeof n.id!=='string'||! /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(n.id)||typeof n.digest!=='string'||! /^[a-f0-9]{64}$/.test(n.digest)||ids.has(n.id))return false;ids.add(n.id)}
 }
 if(r.pos!==undefined&&(!Array.isArray(r.pos)||r.pos.length!==2||!r.pos.every(x=>x===null||(Array.isArray(x)&&[4,5].includes(x.length)&&x.every(t=>typeof t==='number'&&Number.isFinite(t)&&Math.abs(t)<240)))))return false
 if(r.originalCase!==undefined&&!integer(r.originalCase,0,caseCount-1))return false
 if(r.caseEpoch!==undefined&&!integer(r.caseEpoch,0,2147483646))return false
 if(r.savedCases!==undefined){
  if(!r.savedCases||typeof r.savedCases!=='object'||Array.isArray(r.savedCases))return false
  const base={...r};delete base.savedCases
  for(const k of progressFields)delete base[k]
  for(const [id,snapshot] of Object.entries(r.savedCases)){
   if(String(Number(id))!==id||Number(id)===r.id||!exactKeys(snapshot,[],progressFields)||!validState({...base,id:Number(id),...snapshot as any},code))return false
  }
 }
 return validSoloCaseExtension(r)
}
class StorageFault extends Error{}
function parseRecord(raw:string|null,code:string){
 if(raw===null)return null
 try{
  if(raw.length>180000)throw Error()
  const record=JSON.parse(raw)
  if(!exactKeys(record,['schema','version','state'],['schema','version','state'])||record.schema!==1||!integer(record.version,0,Number.MAX_SAFE_INTEGER)||!validState(record.state,code))throw Error()
  return record
 }catch{throw new StorageFault('This local case save is damaged. It has been kept unchanged.')}
}
function makeDb(storage:any){
 const load=(code:string)=>{if(!codePattern.test(code))return null;return parseRecord(storage.getItem(prefix+code),code)}
 const write=(code:string,stateText:string,version:number)=>{
  const state=JSON.parse(stateText)
  if(!validState(state,code)||!integer(version,0,Number.MAX_SAFE_INTEGER))throw new StorageFault('The local case state was invalid; earlier saves were kept.')
  const raw=JSON.stringify({schema:1,version,state})
  if(raw.length>180000)throw new StorageFault('The local case save is too large.')
  storage.setItem(prefix+code,raw)
 }
 return {prepare(q:string){return {bind(...a:any[]){return {
  run(){
   if(q==='DELETE FROM rooms WHERE expires < ?')return {meta:{changes:0}} // no expiry for local progress
   if(q==='INSERT INTO rooms VALUES (?,?,0,?)'){
    const [code,text]=a
    if(!codePattern.test(code)||storage.getItem(prefix+code)!==null)throw new StorageFault('Case code already in use; retry.')
    let count=0;for(let i=0;i<storage.length;i++)if(storage.key(i)?.startsWith(prefix))count++
    if(count>=64)throw new StorageFault('This browser already holds 64 local case saves; existing progress is unchanged.')
    write(code,text,0);return {meta:{changes:1}}
   }
   if(q==='UPDATE rooms SET state=?,version=version+1,expires=? WHERE code=? AND version=?'){
    const [text,,code,version]=a,old=load(code)
    if(!old||old.version!==version)return {meta:{changes:0}}
    write(code,text,version+1);return {meta:{changes:1}}
   }
   throw new StorageFault('Unknown local write.')
  },
  first(){
   if(q!=='SELECT state,version FROM rooms WHERE code=? AND expires>?')throw new StorageFault('Unknown local read.')
   const old=load(a[0]);return old?{state:JSON.stringify(old.state),version:old.version}:null
  }
 }}}}}
}
const allowed=new Set(['switch-case','menu','create','join','sync','walk','find','interview','challenge','note','hint','answer','next','murder-examine','murder-record','murder-share','murder-connect','murder-reconstruct','murder-vote'])
export function createLocalAction({storage,lock}: {storage:any,lock:(fn:()=>Promise<any>)=>Promise<any>}){
 let tail=Promise.resolve()
 const call=async(m:any)=>{
  if(!m||typeof m!=='object'||!allowed.has(m.type))return fail('Unknown local action.')
  if(m.type==='menu')return processAction(makeDb(storage),m)
  if(m.type==='create'){if(m.solo!==true)return fail('Online co-op is not available in this local-only preview.')}
  else if(typeof m.code!=='string'||typeof m.key!=='string'||!codePattern.test(m.code)||!keyPattern.test(m.key))return fail('Resume a saved solo case on this browser; room joining is not available.')
  try{return await lock(()=>processAction(makeDb(storage),m))}
  catch(e){return fail(e instanceof StorageFault?e.message:'Local storage is full, blocked, or unavailable. Your earlier saves were not cleared.')}
 }
 return (m:any)=>{const task=tail.then(()=>call(m));tail=task.then(()=>undefined,()=>undefined);return task}
}
export const localAction=createLocalAction({
 storage:new Proxy({},{get(_target,key){const s=globalThis.localStorage,v=s[key];return typeof v==='function'?v.bind(s):v}}),
 lock:async fn=>{
  if(!globalThis.navigator?.locks)throw new StorageFault('This browser does not support safe local saving. Use an updated browser.')
  return navigator.locks.request('after-hours.local.v1.save',fn)
 }
})
