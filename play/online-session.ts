/* Real server transport. Room credentials stay in the current browser; solo
   local saves use separate fields and never go through this transport. */
export function safeOnlineResume(raw:any){
 try{const value=JSON.parse(raw||'null');return value&&typeof value==='object'&&/^[A-Z0-9]{6}$/.test(value.code)&&/^[A-Za-z0-9_-]{43}$/.test(value.key)?{code:value.code,key:value.key}:null}catch{return null}
}
export function makeOnlineTransport({fetcher=globalThis.fetch,clock=Date.now,setTimer=setTimeout,clearTimer=clearTimeout,onPayload=(_x:any)=>{},onFailure=()=>{},canSend=()=>true}={}){
 let latest:any=null, timer:any=null, walking=false,nextAt=0,epoch=0
 async function request(msg:any){
  const response=await fetcher('/api/action',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',cache:'no-store',body:JSON.stringify(msg),signal:AbortSignal.timeout(12000)})
  if(!response.ok)throw Error('Online service request failed')
  const payload=await response.json()
  if(!payload||!['room','same','error','menu'].includes(payload.type))throw Error('Invalid online service reply')
  return payload
 }
 function schedule(){if(timer!==null||walking||!latest)return;timer=setTimer(()=>{timer=null;void flush()},Math.max(0,nextAt-clock()))}
 async function flush(){
  if(walking||!latest)return
  if(!canSend()){nextAt=clock()+5000;schedule();return}
  const job=latest,row=job.message;latest=null;walking=true;const generation=epoch;nextAt=clock()+1000
  try{const result=await request(row);if(generation===epoch){
   if(result.type==='error'){onFailure()}
   else{onPayload(result);const staleAct=result.type==='room'&&result.code===row.code&&result.key===row.key&&Number.isInteger(result.moveSeq)&&result.moveSeq<row.moveSeq&&Array.isArray(result.pages)&&result.pages.length>0;
    if(staleAct&&!latest){if(job.retry<2)latest={message:{...row,index:result.pages.length-1,version:result.version},retry:job.retry+1};else onFailure()}
   }
  }}catch{if(generation===epoch){if(!latest)latest=job;onFailure();nextAt=Math.max(nextAt,clock()+3000)}}
  finally{walking=false;if(generation===epoch||latest)schedule()}
 }
 function queueWalk(msg:any){latest={message:msg,retry:0};schedule()}
 function reset(){latest=null;epoch++;nextAt=0;if(timer!==null){clearTimer(timer);timer=null}}
 return {request,queueWalk,reset}
}
// Native per-tab identity prevents a second same-profile browser tab joining
// the partner seat from overwriting the first tab's own reconnect credential.
// Durable last room is explicit Resume fallback only, not automatic rejoin.
export function makeOnlineSeatSession(tab:any,durable:any){
 const activeKey='after-hours.online.active.v1',modeKey='after-hours.active.mode.v1',lastKey='onlineQuay'
 const read=(s:any,k:string)=>{try{return s.getItem(k)}catch{return null}}
 const write=(s:any,k:string,v:string)=>{try{s.setItem(k,v);return s.getItem(k)===v}catch{return false}}
 const active=()=>safeOnlineResume(read(tab,activeKey))
 const last=()=>safeOnlineResume(read(durable,lastKey))
 return {active,last,resume:()=>active()||last(),mode:()=>read(tab,modeKey)==='online'?'online':'local',setMode:(mode:string)=>write(tab,modeKey,mode==='online'?'online':'local'),save(pointer:any){const value=JSON.stringify(pointer);if(!safeOnlineResume(value))return false;const ok=write(tab,activeKey,value);write(durable,lastKey,value);write(tab,modeKey,'online');return ok}}
}
