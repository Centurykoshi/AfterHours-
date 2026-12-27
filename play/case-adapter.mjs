// Browser-only adapter. Pass ONLY records already projected to this player by
// the case server. Never import the authoritative case JSON into the private UI.
import {mountStripTable} from './strip-table.mjs'
const toMinute=s=>{if(!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s))return null;const[h,m]=s.split(':').map(Number);return h*60+m}
const time=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')
export function parseCrossings(source){
 const out=[]
 for(const [key,value] of source?.visual?.rows||[]){
  const minute=toMinute(key),badge=String(value).match(/\bLQ-\d{2}\b/),dir=String(value).match(/\b(entry|in|exit|out)\b/i)
  if(minute!==null&&badge&&dir)out.push({id:'stamp.'+out.length,minute,badge:badge[0],dir:/^(?:entry|in)$/i.test(dir[1])?'IN':'OUT'})
 }
 return out
}
export function projectCinemaStrip({records=[],solo=false,sharedIds=[],closed=false,concluded=false,accepted=null}){
 const shared=new Set(sharedIds),usable=new Map(records.filter(r=>r&&typeof r.text==='string'&&(solo||shared.has(r.id))).map(r=>[r.id,r]))
 const register=usable.get('access_log'),brief=usable.get('medical_brief'),live=usable.get('last_call'),dispatch=usable.get('dispatch_record')
 const rows=parseCrossings(register);const ids=register&&brief?['medical_brief','access_log']:register&&live&&dispatch?['last_call','dispatch_record','access_log']:[]
 const ready=ids.length>0&&rows.length>=2
 const docs=[brief,live,dispatch].filter(Boolean).map(r=>({id:r.id,title:r.title,note:r.visual?.rows?.map(row=>row.join(': ')).join(' · ')||r.text}))
 const lo=ready?Math.floor(Math.min(...rows.map(x=>x.minute))/5)*5:0, hi=ready?Math.ceil(Math.max(...rows.map(x=>x.minute))/5)*5:0
 const view={id:'cinema.access-window.v1',ready,docs,recorded:!!concluded,closed, ...(ready?{lo,hi,rows}:{}),...(concluded&&accepted?{finding:accepted.finding,acceptedWindow:[toMinute(accepted.start),toMinute(accepted.end)],acceptedRows:rows.filter(x=>x.badge===accepted.badge&&((x.dir==='IN'&&time(x.minute)===accepted.entry)||(x.dir==='OUT'&&time(x.minute)===accepted.exit))).map(x=>x.id)}:{})}
 return {view,ids}
}
export function toCinemaAttempt(p,attempt){
 if(!p.view.ready||p.view.closed)return {ok:false,message:'This table is not available for the active case.'}
 if(!Array.isArray(attempt.window)||attempt.window.length!==2||!attempt.window.every(x=>Number.isInteger(x)&&x>=p.view.lo&&x<=p.view.hi)||attempt.window[1]<=attempt.window[0])return {ok:false,message:'Place last contact before discovery.'}
 if(!Array.isArray(attempt.rows)||attempt.rows.length!==2||attempt.rows[0]===attempt.rows[1])return {ok:false,message:'Mark two different printed crossings. Tap either again to lift its mark.'}
 const pair=attempt.rows.map(id=>p.view.rows.find(x=>x.id===id));if(!pair.every(Boolean))return {ok:false,message:'Choose printed stamps from the current register.'}
 const [a,b]=pair.sort((a,b)=>a.minute-b.minute)
 if(a.minute<attempt.window[0]||b.minute>attempt.window[1])return {ok:false,message:'One of your marked crossings lies outside your two clips.'}
 if(a.dir!=='IN'||b.dir!=='OUT')return {ok:false,message:'An outward stamp cannot serve as an entry: compare the direction printed on each.'}
 if(a.badge!==b.badge)return {ok:false,message:'The pass marks on these two stamps are different.'}
 return {ok:true,request:{type:'murder-reconstruct',recordIds:[...p.ids],start:time(attempt.window[0]),end:time(attempt.window[1]),entry:time(a.minute),exit:time(b.minute),badge:a.badge}}
}
export function mountCinemaStrip(host,context,submitVerified){
 const p=projectCinemaStrip(context)
 return mountStripTable(host,{view:p.view,caseId:'light-left-on-v1',onSubmit:async a=>{
  const check=toCinemaAttempt(p,a);if(!check.ok)return check
  // Caller MUST resolve only from a server receipt or a returned room whose
  // confirmed conclusions now include 'access-window' (or its local equivalent).
  return await submitVerified(check.request)
 }})
}

export function fromMurderRoom(room){
 if(room?.type!=='room'||room.id!==9||room.story?.version!=='light-left-on-v1')return null
 const story=room.story, formed=story.conclusions.find(x=>x.id==='access-window'&&x.formed===true),r=story.records
 return {records:r,solo:room.solo,sharedIds:r.filter(x=>x.shared).map(x=>x.id),closed:story.closed,concluded:!!formed,accepted:formed?.marks?{...formed.marks,finding:formed.text}:null,formedText:formed?.text}
}
export function confirmRoomResult(prior,reply) {
 if(reply?.type==='error')return {ok:false,message:reply.message}
 if(reply?.type!=='room'||reply.id!==9||reply.code!==prior.code||reply.key!==prior.key||reply.story?.version!==prior.story?.version)return {ok:false,message:'No confirmation from this case. Your markings are still on the table.'}
 const recorded=reply.story.conclusions.find(c=>c.id==='access-window'&&c.formed===true)
 return recorded?.text?{ok:true,finding:recorded.text}:{ok:false,message:'The register comparison was not confirmed. Recheck the source slips and stamps.'}
}
export function mountFromMurderRoom(host,room,submitAndWait){
 const ctx=fromMurderRoom(room)
 if(!ctx){host.replaceChildren();return {destroy(){}}}
 if(ctx.concluded&&!ctx.accepted){
  const el=document.createElement('p');el.textContent=ctx.formedText||'The register reconstruction is recorded.';host.replaceChildren(el);return{destroy(){host.replaceChildren()}}
 }
 return mountCinemaStrip(host,ctx,async request=>confirmRoomResult(room,await submitAndWait(request)))
}
