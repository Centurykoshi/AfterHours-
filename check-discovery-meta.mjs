import './build.mjs'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const worker=(await import('./dist/server/index.js')).default,sql=new DatabaseSync(':memory:');sql.exec(readFileSync('drizzle/0000_rooms.sql','utf8'))
const DB={prepare:q=>({bind:(...a)=>({run:()=>({meta:sql.prepare(q).run(...a)}),first:()=>sql.prepare(q).get(...a)})})}
const call=async(type,m={})=>(await worker.fetch(new Request('http://localhost/action',{method:'POST',body:JSON.stringify({type,...m})}),{DB})).json()
const books=JSON.parse(readFileSync('cases.json','utf8')),topics=JSON.parse(readFileSync('interviews.json','utf8'));
let count=0;const eq=(a,b,msg)=>{assert.deepEqual(a,b,msg);count++};const ok=(x,msg)=>{assert.ok(x,msg);count++}
const auth=(r,index=0)=>({key:r.key,code:r.code,index});const row=a=>JSON.parse(sql.prepare('SELECT state FROM rooms WHERE code=?').get(a.code).state)
const write=(a,state)=>sql.prepare('UPDATE rooms SET state=? WHERE code=?').run(JSON.stringify(state),a.code)
const timestamp=(at,start)=>ok(Number.isSafeInteger(at)&&at>=start&&at<=Date.now(),'actual accepted server timestamp');
const point=(j,seat,line,n)=>((line%n+j)%3)*4+(seat*2+Math.floor((line%n)/3)+j)%4
const a=auth(await call('create',{id:0,solo:false})),b=auth(await call('join',{code:a.code}));
const pA=(await call('sync',a)).pages[0],pB=(await call('sync',b)).pages[0];
for(const s of [...pA.spots,...pB.spots])ok(!('foundAt'in s)&&!('foundBy'in s));
for(const t of [...pA.interviews,...pB.interviews])ok(!('heardAt'in t)&&!('challengedAt'in t));
const target=pA.spots[0].id,other=pB.spots[0].id,legacy=pA.spots[1].id;
// Exact old-schema room record: found without metadata and old interview heard.
const old=row(a);old.found=[legacy];old.interviews={0:{[topics[0][0][0].id]:{heard:true,challenged:false}}};write(a,old)
let r=await call('sync',a),s=r.pages[0].spots.find(x=>x.id===legacy);ok(s.found&&!('foundAt'in s)&&!('foundBy'in s));ok(r.pages[0].interviews[0].heard&&!('heardAt'in r.pages[0].interviews[0]))
const start=Date.now();const [first,second]=await Promise.all([call('find',{...a,spot:target,foundAt:1,foundBy:1}),call('find',{...a,spot:target})]);
const found=first.pages[0].spots.find(x=>x.id===target),repeat=second.pages[0].spots.find(x=>x.id===target);timestamp(found.foundAt,start);eq(found.foundBy,0);eq(repeat.foundAt,found.foundAt);eq(repeat.foundBy,0);eq(first.points,5);eq(second.points,5)
ok(!(await call('sync',b)).pages[0].spots.some(x=>x.id===target),'private spot metadata withheld');
const tB=topics[0][0][1],startB=Date.now(),heard=await call('interview',{...b,topic:tB.id,heardAt:1});timestamp(heard.pages[0].interviews[0].heardAt,startB);ok(!('challengedAt'in heard.pages[0].interviews[0]));eq((await call('interview',{...b,topic:tB.id})).pages[0].interviews[0].heardAt,heard.pages[0].interviews[0].heardAt)
const targetB=point(0,1,tB.evidenceLine,Math.min(6,books[0].acts[0].clues[1].length));const beforeFind=Date.now();r=await call('find',{...b,spot:targetB,foundBy:0});s=r.pages[0].spots.find(x=>x.id===targetB);timestamp(s.foundAt,beforeFind);eq(s.foundBy,1);const e=r.pages[0].interviews[0].evidenceOptions.find(e=>e.id===`1:${tB.evidenceLine}`);eq(e.foundAt,s.foundAt);eq(e.foundBy,1)
const before=Date.now(),challenged=await call('challenge',{...b,topic:tB.id,evidence:e.id,challengedAt:1});const t=challenged.pages[0].interviews[0];timestamp(t.challengedAt,before);eq(t.heardAt,heard.pages[0].interviews[0].heardAt);eq((await call('challenge',{...b,topic:tB.id,evidence:e.id})).pages[0].interviews[0].challengedAt,t.challengedAt)
const corr=(await call('sync',a)).pages[0].corroborated[0];eq(corr.challengedAt,t.challengedAt);ok(!('heardAt'in corr)&&!('claim'in corr)&&!('evidenceText'in corr)&&!('correction'in corr));
// Old heard status gains a real challenge timestamp, never a fabricated old hearing date.
const tA=topics[0][0][0],targetA=point(0,0,tA.evidenceLine,Math.min(6,books[0].acts[0].clues[0].length));await call('find',{...a,spot:targetA});r=await call('challenge',{...a,topic:tA.id,evidence:`0:${tA.evidenceLine}`});ok(!('heardAt'in r.pages[0].interviews[0]));timestamp(r.pages[0].interviews[0].challengedAt,start)
for(const auth0 of [a,b])for(const spot of (await call('sync',auth0)).pages[0].spots)if(!spot.found)await call('find',{...auth0,spot:spot.id});
ok((await call('answer',{...a,values:books[0].acts[0].answers.map(t=>t.join(' '))})).pages[0].answers);await call('next',a);await call('next',b)
const resumed=await call('join',a);eq(resumed.pages.length,2);eq(resumed.pages[0].spots.find(x=>x.id===target).foundAt,found.foundAt);ok(!('foundAt'in resumed.pages[0].spots.find(x=>x.id===legacy)));ok(resumed.pages[1].spots.every(x=>!('foundAt'in x)));ok(resumed.pages[1].interviews.every(x=>!('heardAt'in x)))
// In solo, the actor and the private file seat are distinct: the single
// authenticated player may discover the other file's record, not impersonate.
const solo=auth(await call('create',{id:1,solo:true})),ss=(await call('sync',solo)).pages[0].spots.find(x=>x.seat===1);r=await call('find',{...solo,spot:ss.id});s=r.pages[0].spots.find(x=>x.id===ss.id);eq(s.seat,1);eq(s.foundBy,0);timestamp(s.foundAt,start)
console.log(`PASS ${count} real discovery metadata checks: accepted timestamps only, legacy unknown, acting/private seat distinction, no cross-seat leak, duplicate/race/reconnect and act history preserved`)
