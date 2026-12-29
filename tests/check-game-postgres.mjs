import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';import {readFileSync} from 'node:fs';
import {createGameService,hashCredential,randomSeatCredential} from '../server/game-action.mjs';import {createPrismaRoomStore} from '../server/prisma-room-store.mjs';import {makeTestDb} from './pglite-prisma-adapter.mjs';
const t=await makeTestDb(),store=createPrismaRoomStore(t.prisma),{processAction:rawCall}=createGameService(store,{allowSolo:true}),call=m=>rawCall(m?.type==='create'&&!m.createClaim?{...m,createClaim:randomSeatCredential()}:m?.type==='join'&&!m.key&&!m.joinClaim?{...m,joinClaim:randomSeatCredential()}:m),action=(u,type,p={})=>call({code:u.code,key:u.key,index:0,type,...p});
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++},ok=x=>{assert(x);n++},err=async p=>eq((await p).type,'error');
const cases=JSON.parse(readFileSync(new URL('../server/cases.json',import.meta.url),'utf8'));
const before=t.calls;for(const m of [null,[],{}, {type:'create',id:15,solo:false},{type:'create',id:0,solo:'false'},{type:'sync',code:'BAD'}, {type:'menu',unexpected:true},{type:'walk',code:'ABCDEF',key:'invalid',index:0,pos:[0,0,0,0]},{type:'murder-vote',code:'ABCDEF',key:randomSeatCredential(),index:0,suspect:'x',motive:'x',falseAlibi:'x',proofIds:['x','x']}])await err(call(m));
eq(t.calls,before);eq((await call({type:'menu',index:-1})).cases.length,15);eq(t.calls,before);
const network=createGameService(store).processAction;await err(network({type:'create',id:9,solo:true,createClaim:randomSeatCredential()}));eq(t.calls,before);
const first=await call({type:'create',id:9,solo:false,avatar:1,index:-1});eq(first.type,'room');ok(/^[A-HJ-NP-Z2-9]{6}$/.test(first.code));ok(/^[A-Za-z0-9_-]{43}$/.test(first.key));eq(first.seat,0);
const concurrent=await Promise.all([call({type:'join',code:first.code,index:-1}),call({type:'join',code:first.code,index:-1})]);eq(concurrent.filter(x=>x.type==='room').length,1);eq(concurrent.filter(x=>x.type==='error').length,1);const partner=concurrent.find(x=>x.type==='room');eq(partner.seat,1);ok(partner.key!==first.key);
const row=(await t.db.query('SELECT state,version FROM public.after_hours_rooms WHERE code=$1',[first.code])).rows[0];eq(row.state.keys,[hashCredential(first.key),hashCredential(partner.key)]);ok(!JSON.stringify(row.state).includes(first.key));ok(!JSON.stringify(row.state).includes(partner.key));
for(const who of [first,partner]){const synced=await action(who,'sync');eq(synced.key,who.key);eq(synced.online,true);ok(!JSON.stringify(synced).includes(row.state.keys[0]));ok(!JSON.stringify(synced).includes(row.state.keys[1]));ok(!JSON.stringify(synced).includes(who===first?partner.key:first.key));eq((await action(who,'sync',{version:synced.version})).type,'same');}
await err(call({type:'join',code:first.code}));await err(action({...first,key:randomSeatCredential()},'sync'));await err(action({...first,key:row.state.keys[0]},'sync'));
const other=await call({type:'create',id:0,solo:false});await err(action({...other,key:first.key},'sync'));
const notes=[{text:'first synthetic observation',noteId:randomUUID()},{text:'second synthetic observation',noteId:randomUUID()}];
const actual=await Promise.all([action(first,'note',notes[0]),action(first,'note',notes[0]),action(partner,'note',notes[1])]);ok(actual.every(x=>x.noteReceipt?.accepted));let final=await action(first,'sync');eq(final.notes.length,2);eq(new Set(final.notes).size,2);await err(action(first,'note',{...notes[0],text:'changed draft'}));await err(action(first,'note',{text:'stale draft',noteId:randomUUID(),index:1}));eq((await action(first,'sync')).notes.length,2);
const pos=[-1,184,-98,.7,0];eq((await action(first,'sync')).moveSeq,-1);await action(first,'walk',{pos,moveSeq:0});eq((await action(partner,'sync')).partner,pos);
const newPos=[-1,185,-97,.8,0];await Promise.all([action(first,'walk',{pos,moveSeq:1}),action(first,'walk',{pos:newPos,moveSeq:2})]);eq((await action(partner,'sync')).partner,newPos);const latest=await action(first,'sync');eq(latest.moveSeq,2);eq((await action(first,'walk',{pos,moveSeq:1})).version,latest.version);eq((await action(first,'walk',{pos:newPos,moveSeq:2})).version,latest.version);eq((await action(partner,'sync')).partner,newPos);await err(action(first,'walk',{pos}));
// Two independent worker instances against the same durable store: no process-local session state.
const again=createGameService(createPrismaRoomStore(t.prisma)).processAction;eq((await again({type:'join',code:first.code,key:first.key})).key,first.key);eq((await again({type:'join',code:first.code,key:partner.key})).seat,1);
// Immutable source rules preserve all 9 legacy four-act solo and real paired cases.
for(const solo of [true,false])for(const [id,b] of cases.entries()){
 const room=await call({type:'create',id,solo});let x=room,y=solo?room:await call({type:'join',code:room.code});
 for(const [index,act] of b.acts.entries()){
  const run=(u,type,p={})=>action(u,type,{index,...p});
  const page=(await run(x,'sync')).pages[index];eq(page.answers,undefined);ok(page.spots.every(s=>!s.lines.length));
  for(const [k,s] of page.spots.entries())eq((await run(k%2?y:x,'find',{spot:s.id})).type,'room')
  for(const u of solo?[x]:[x,y]){const after=(await run(u,'sync')).pages[index];eq(after.spots.flatMap(s=>s.lines).sort(),act.clues.flat().sort());eq(after.leadsLeft,0)}
  await err(run(x,'answer',{values:['wrong']}));const values=act.answers.map(v=>v.join(' '));const solved=await Promise.all([run(x,'answer',{values}),run(solo?x:y,'answer',{values})]);ok(solved.every(r=>r.pages[index].answers));eq(solved[0].points,solved[1].points);
  if(index<3){if(solo)await run(x,'next');else await Promise.all([run(x,'next'),run(y,'next')]);eq((await run(x,'sync')).pages.length,index+2);}
 }
 console.log('Legacy shared-service full case passed',id,solo?'test solo':'two independent seats');
}
// Exact PostgreSQL constraints reject raw/plain/numeric credentials, invalid code and version.
for(const state of [{code:'ABCDEF',keys:['plain']},{code:'ABCDEF',keys:[]},{code:'ABCDEF',keys:['a'.repeat(64),'a'.repeat(64)]},{code:'ABCDEF',keys:[1e63]},{code:'ZZZZZZ',keys:['a'.repeat(64)]}]){await assert.rejects(t.db.query('INSERT INTO public.after_hours_rooms(code,state,version,expires_at) VALUES($1,$2::jsonb,0,$3)',['ABCDEF',JSON.stringify(state),new Date(Date.now()+1000)]),e=>e.code==='23514');n++;}
for(const id of [13,14]){
 const file=await call({type:'create',id,solo:true})
 eq(file.type,'room')
 eq(file.id,id)
 const page=file.pages[0]
 eq(page.interviews.length,2)
 eq(page.spots.length,6)
 ok(!page.answers)
 for(const topic of page.interviews){
  ok(topic.venue>=14&&topic.venue<=16)
  const heard=await action(file,'interview',{topic:topic.id})
  eq(heard.type,'room')
  ok(heard.pages[0].interviews.find(t=>t.id===topic.id).claim)
 }
}
await t.db.close();
const cap=await makeTestDb(),capStore=createPrismaRoomStore(cap.prisma,{maxActiveRooms:2});let clock=1_800_000_000_000;const rawCS=createGameService(capStore,{clock:()=>clock}).processAction,cs=m=>rawCS(m.type==='create'?{...m,createClaim:randomSeatCredential()}:m);
const rooms=await Promise.all([cs({type:'create',id:0,solo:false}),cs({type:'create',id:9,solo:false}),cs({type:'create',id:1,solo:false})]);eq(rooms.filter(x=>x.type==='room').length,2);eq(rooms.filter(x=>x.type==='error').length,1);const old=rooms.find(x=>x.type==='room');clock+=86_400_001;await err(cs({type:'sync',code:old.code,key:old.key}));eq((await cs({type:'create',id:9,solo:false})).type,'room');eq(Number((await cap.db.query('SELECT count(*) AS n FROM public.after_hours_rooms')).rows[0].n),1);await cap.db.close();
console.log('PostgreSQL service/store canonical checks passed',n,'; actual SQL synthetic PGlite, NOT live Prisma/Neon');
