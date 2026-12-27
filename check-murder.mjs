import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import './build.mjs'
const db=new DatabaseSync(':memory:');db.exec(readFileSync('drizzle/0000_rooms.sql','utf8'))
const DB={prepare:q=>({bind:(...a)=>({run:()=>({meta:db.prepare(q).run(...a)}),first:()=>db.prepare(q).get(...a)})})}
const {default:worker}=await import('./dist/server/index.js')
const c=JSON.parse(readFileSync('murder-case.json','utf8'))
let checks=0
const eq=(a,b)=>{assert.deepEqual(a,b);checks++}
const yes=(a)=>{assert(a);checks++}
const call=async(type,m={})=>(await worker.fetch(new Request('http://localhost/action',{method:'POST',body:JSON.stringify({type,...m})}),{DB})).json()
const actor=r=>({code:r.code,key:r.key,index:0})
const run=(u,t,p={})=>call(t,{...u,...p})
const err=async(u,t,p)=>eq((await run(u,t,p)).type,'error')
const get=u=>run(u,'sync')
const hidden=(room,i,solo)=>{
 yes(room.type==='room'&&room.story);eq(room.id,c.id);eq(room.story.version,c.version)
 const body=JSON.stringify(room.story);for(const k of ['"solution"','"detailAnswer"','"alternatives"','"reconstruction"'])yes(!body.includes(k))
 yes(!room.pages[0].answers);if(!room.story.closed)yes(!room.story.resolution&&!room.story.debrief)
 const v=room.story;for(const r of v.records)if(!solo&&r.seat!==i)yes(r.shared)
 for(const r of v.inspections)yes(c.records.some(e=>e.id===r.id&&e.text===r.text))
 eq(v.resources.length,c.records.length);for(const r of v.resources)yes(!r.text)
 for(const r of v.records)yes(c.records.some(x=>x.id===r.id&&x.text===r.text))
}
const scene=e=>({recordId:e.id,area:c.locations.find(l=>l.id===e.location).area,...(Number.isInteger(e.marker)?{marker:e.marker}:{person:e.person})});
const rec=async(u,id,roomSeat)=>{
 const src=c.records.find(x=>x.id===id);let before=await get(u);hidden(before,roomSeat,before.solo);
 await err(u,'murder-record',{recordId:id,detail:src.detailAnswer??'record'});
 await err(u,'murder-examine',{...scene(src),area:99});
 await err(u,'murder-examine',{...scene(src),...(Number.isInteger(src.marker)?{marker:99}:{person:'wrong-person'})});
 let opened=await run(u,'murder-examine',scene(src));eq(opened.points,before.points);eq(opened.story.inspections.find(x=>x.id===id).text,src.text);hidden(opened,roomSeat,before.solo);
 eq((await run(u,'murder-examine',scene(src))).version,opened.version)
 await err(u,'murder-record',{recordId:id,detail:'incorrect-observation'});
 let found=await run(u,'murder-record',{recordId:id,detail:src.detailAnswer??'record'});eq(found.points,before.points+5);yes(found.story.records.some(x=>x.id===id));yes(!found.story.inspections.some(x=>x.id===id));hidden(found,roomSeat,before.solo);
 eq((await run(u,'murder-record',{recordId:id,detail:src.detailAnswer??'record'})).points,found.points)
 return found;
}
const find=(room,id)=>room.story.conclusions.find(x=>x.id===id)
const connect=async(u,f,ids)=>{
 let before=await get(u);let after=await run(u,'murder-connect',{conclusionId:f,recordIds:ids});eq(after.type,'room');eq(after.points,before.points+10);yes(find(after,f).formed);eq(find(after,f).recordIds,ids);
 eq((await run(u,'murder-connect',{conclusionId:f,recordIds:ids})).version,after.version)
}
const menu=await call('menu');eq(menu.cases.length,10);eq(menu.cases.at(-1).id,9);yes(menu.cases.at(-1).featured)
for(const path of ['/murder-case.json','/murder-engine.js','/worker.js'])eq((await worker.fetch(new Request('http://localhost'+path),{DB})).status,404)
const truth=c.solution;
const vote={suspect:truth.suspect,motive:truth.motive,falseAlibi:truth.falseAlibi,proofIds:c.accusation.requiredProof};
for(const solo of [true,false])for(const variant of [0,1]){
 const initial=await call('create',{id:9,solo}),u=actor(initial);hidden(initial,0,solo);eq(initial.story.records.length,0);eq(initial.story.inspections.length,0);eq(initial.story.conclusions.every(x=>!x.formed),true);
 let v=u;if(!solo){const joined=await call('join',{code:u.code});v=actor(joined);hidden(joined,1,false);eq(joined.online,true);await err(u,'murder-examine',{recordId:'access_log'});await err(v,'murder-examine',{recordId:'medical_brief'});await err(u,'murder-share',{recordId:'access_log'});await err({...u,key:'invalid'},'murder-examine',{recordId:'medical_brief'})}
 const legacyFind=await run(u,'find',{spot:0});eq(legacyFind.points,0);eq(legacyFind.story.records.length,0);eq((await run(u,'answer',{values:[truth.suspect]})).story.closed,false);
 await err(u,'murder-vote',vote);await err(u,'murder-connect',{conclusionId:'window',recordIds:['medical_brief']});await err(u,'murder-examine',{recordId:'constructor'});await err(u,'murder-examine',{recordId:'__proto__'});
 const must=['window','access-window','presence','alibi','motive'];const chosen={};for(const id of must){const f=c.conclusions.find(x=>x.id===id);chosen[id]=f.alternatives[Math.min(variant,f.alternatives.length-1)];}
 // Both genuine alternative routes solve without any optional alibi chain or all objects.
 const needed=[...new Set(Object.values(chosen).flat())];yes(needed.length<c.records.length);
 for(const id of needed){const e=c.records.find(x=>x.id===id),a=solo?u:e.seat===0?u:v,other=e.seat===0?v:u;await rec(a,id,solo?0:e.seat);
  if(!solo){const unseen=await get(other);yes(!unseen.story.records.some(x=>x.id===id));yes(!unseen.story.inspections.some(x=>x.id===id));yes(!unseen.story.resources.some(x=>x.id===id));eq((await run(other,'murder-share',{recordId:id})).version,partner.version);
   if(id==='office_audit'){await err(u,'murder-connect',{conclusionId:'presence',recordIds:chosen.presence});}
   const shared=await run(a,'murder-share',{recordId:id});yes(shared.story.records.find(x=>x.id===id).shared);const seen=await get(other);yes(seen.story.records.find(x=>x.id===id).shared);eq(seen.story.records.find(x=>x.id===id).text,e.text);eq((await run(a,'murder-share',{recordId:id})).version,shared.version);hidden(seen,1-e.seat,false);}
 }
 await err(u,'murder-connect',{conclusionId:'access-window',recordIds:chosen['access-window']});await err(u,'murder-connect',{conclusionId:'presence',recordIds:chosen.presence});
 await connect(u,'window',chosen.window);
 await err(u,'murder-reconstruct',{recordIds:chosen['access-window'],...c.reconstruction,start:'22:01'});await err(u,'murder-reconstruct',{recordIds:chosen['access-window'],...c.reconstruction,badge:'LQ-07'});await err(u,'murder-reconstruct',{recordIds:['access_log'],...c.reconstruction});
 let pre=await get(u);let actual=await run(u,'murder-reconstruct',{recordIds:chosen['access-window'],...c.reconstruction});yes(find(actual,'access-window').formed);eq(find(actual,'access-window').marks,c.reconstruction);eq(find(await get(u),'access-window').marks,c.reconstruction);eq(actual.points,pre.points+10);eq((await run(u,'murder-reconstruct',{recordIds:chosen['access-window'],...c.reconstruction})).version,actual.version);
 await err(u,'murder-connect',{conclusionId:'presence',recordIds:chosen.presence.filter(x=>x!=='office_audit')});
 for(const id of ['presence','alibi','motive'])await connect(u,id,chosen[id]);
 let formed=await get(u);eq(formed.story.conclusions.filter(x=>x.formed).length,5);yes(!formed.story.closed);yes(!formed.story.resolution);
 await err(u,'murder-connect',{conclusionId:'motive',recordIds:[...chosen.motive,chosen.motive[0]]});await err(u,'murder-vote',{...vote,proofIds:['window']});await err(u,'murder-vote',{...vote,suspect:'unknown'});
 const wrong={...vote,suspect:c.suspects.find(x=>x.id!==truth.suspect).id};
 if(!solo){const first=await run(u,'murder-vote',wrong);yes(!first.story.closed);yes(first.story.votes[0]);eq(first.story.ownVote.suspect,wrong.suspect);const other=await get(v);yes(!other.story.ownVote);yes(!other.story.resolution);
 const disagree=await run(v,'murder-vote',vote);yes(disagree.story.review);yes(!disagree.story.closed);yes(!disagree.story.resolution);
 const matchingWrong=await run(v,'murder-vote',wrong);eq(matchingWrong.story.votes,[false,false]);yes(matchingWrong.story.review);yes(!matchingWrong.story.closed);yes(!matchingWrong.story.resolution);
 const submitted=await run(u,'murder-vote',vote);yes(!submitted.story.closed);eq(submitted.story.votes,[true,false]);}
 else{const bad=await run(u,'murder-vote',wrong);yes(!bad.story.closed);eq(bad.story.votes,[false,false]);yes(!bad.story.resolution)}
 const closed=await run(solo?u:v,'murder-vote',vote);yes(closed.story.closed);eq(closed.story.resolution,truth.resolution);eq(closed.points,formed.points+100);eq((await run(u,'murder-vote',vote)).points,closed.points);eq((await get(u)).story.closed,true);
 if(!solo)eq((await get(v)).story.closed,true);
 console.log('new case fully resolved via route',variant+1,solo?'solo':'co-op','required records',needed.length)
}
// Actual simultaneous replay of the same accepted record must award once under CAS.
const room=await call('create',{id:9,solo:true}),u=actor(room);await run(u,'murder-examine',scene(c.records.find(e=>e.id==='medical_brief')));
const both=await Promise.all([run(u,'murder-record',{recordId:'medical_brief',detail:'record'}),run(u,'murder-record',{recordId:'medical_brief',detail:'record'})]);yes(both.every(x=>x.type==='room'&&x.points===5));eq((await get(u)).story.records.length,1);
console.log('Murder case exact API gates passed',checks);
