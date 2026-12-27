// Real existing worker and in-memory D1 API shape. No new database migration.
import './build.mjs'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
const worker=(await import('./dist/server/index.js')).default,
 books=JSON.parse(readFileSync('cases.json','utf8')), topics=JSON.parse(readFileSync('interviews.json','utf8')),
 sql=new DatabaseSync(':memory:')
sql.exec(readFileSync('drizzle/0000_rooms.sql','utf8'))
const DB={prepare:q=>({bind:(...a)=>({run:()=>({meta:sql.prepare(q).run(...a)}),first:()=>sql.prepare(q).get(...a)})})}
const call=async(type,m={})=>(await worker.fetch(new Request('http://localhost/action',{method:'POST',body:JSON.stringify({type,...m})}),{DB})).json()
const get=(r,j)=>r.pages[j], findTopic=(r,j,id)=>get(r,j).interviews.find(t=>t.id===id)
const credential=r=>({code:r.code,key:r.key})
const point=(j,seat,line,n)=>((line%n+j)%3)*4+(seat*2+Math.floor((line%n)/3)+j)%4
let checks=0
function ok(condition,message){assert.ok(condition,message);checks++}
function eq(a,b,message){assert.deepEqual(a,b,message);checks++}
// All existing cases now have exactly one authored topic per seat and act.
const ids=new Set();eq(Object.keys(topics),books.map((_,id)=>String(id)))
const hosts={4:'Projectionist',5:'Archivist',6:'Mechanic',7:'Gardener',8:'Radio host',9:'Curator',10:'Postmaster',11:'Astronomer',12:'Photographer',13:'Attendant'}
for(const [id,acts] of Object.entries(topics)){eq(acts.length,4);acts.forEach((pair,j)=>{eq(pair.map(t=>t.seat),[0,1]);for(const t of pair){ok(!ids.has(t.id),'unique stable topic ID');ids.add(t.id);eq(t.host,hosts[t.venue]);const line=books[Number(id)].acts[j].clues[t.seat][t.evidenceLine];ok(typeof line==='string'&&line.length>0);if(id!=='0')eq(t.evidenceText,line);ok([t.title,t.claim,t.followup,t.correction].every(x=>typeof x==='string'&&x.length>0&&!/[<>]/.test(x)),'plain authored text')}})}
eq(ids.size,72)
for(const caseId of [7,8])for(const solo of [true,false]){
 const a=await call('create',{id:caseId,solo}),x=credential(a),b=solo?a:await call('join',{code:a.code}),y=credential(b)
 const users=solo?[x,x]:[x,y]
 for(let j=0;j<4;j++){
  for(const t of topics[caseId][j]){
   const auth=users[t.seat],other=users[1-t.seat],m={...auth,index:j},om={...other,index:j}
   let page=get(await call('sync',auth),j),lead=page.interviews.find(z=>z.id===t.id)
   ok(lead&&!lead.heard&&!('claim' in lead)&&!('correction' in lead),'uninterviewed claim private');eq(t.evidenceText,books[caseId].acts[j].clues[t.seat][t.evidenceLine],'actual source provenance');ok(!('evidenceText' in lead),'private provenance not transmitted');eq(lead.evidenceOptions,[])
   if(!solo){
    ok(!get(await call('sync',other),j).interviews.some(z=>z.id===t.id),'other seat metadata withheld')
    eq((await call('interview',{...om,topic:t.id})).type,'error')
    eq((await call('challenge',{...om,topic:t.id,evidence:`${t.seat}:${t.evidenceLine}`})).type,'error')
   }
   eq((await call('challenge',{...m,topic:t.id,evidence:`${t.seat}:${t.evidenceLine}`})).type,'error','must speak first')
   let state=await call('interview',{...m,topic:t.id}),heard=findTopic(state,j,t.id),start=state.points
   ok(heard.heard&&!heard.challenged&&heard.claim===t.claim&&!('correction' in heard),'actual testimony unlocked, no solution')
   ok(!('evidenceLine' in heard)&&!('answers' in get(state,j)),'no target/answer in projection')
   const repeated=await call('interview',{...m,topic:t.id});eq(repeated.version,state.version);eq(repeated.points,start)
   eq((await call('challenge',{...m,topic:t.id,evidence:`${t.seat}:${t.evidenceLine}`})).type,'error','undiscovered right line rejected')
   const lines=books[caseId].acts[j].clues[t.seat],n=Math.min(6,lines.length),target=point(j,t.seat,t.evidenceLine,n)
   const otherLine=lines.findIndex((_,i)=>i!==t.evidenceLine&&point(j,t.seat,i,n)!==target)
   if(otherLine>=0){
    state=await call('find',{...m,spot:point(j,t.seat,otherLine,n)})
    ok(findTopic(state,j,t.id).evidenceOptions.some(e=>e.id===`${t.seat}:${otherLine}`),'actual wrong record shown')
    const before=state.points,wrong=await call('challenge',{...m,topic:t.id,evidence:`${t.seat}:${otherLine}`});eq(wrong.type,'error');state=await call('sync',auth);eq(state.points,before);ok(!findTopic(state,j,t.id).challenged)
   }
   state=await call('find',{...m,spot:target});
   ok(findTopic(state,j,t.id).evidenceOptions.some(e=>e.id===`${t.seat}:${t.evidenceLine}`),'only found actual target now available')
   const before=state.points,[challenge,raceDuplicate]=await Promise.all([call('challenge',{...m,topic:t.id,evidence:`${t.seat}:${t.evidenceLine}`}),call('challenge',{...m,topic:t.id,evidence:`${t.seat}:${t.evidenceLine}`})]);eq(challenge.points,before+15);eq(raceDuplicate.points,before+15);eq(findTopic(challenge,j,t.id).correction,t.correction)
   const duplicate=await call('challenge',{...m,topic:t.id,evidence:`${t.seat}:${t.evidenceLine}`});eq(duplicate.version,challenge.version);eq(duplicate.points,challenge.points)
   const recovered=await call('join',auth);eq(findTopic(recovered,j,t.id).correction,t.correction,'reconnect retains record')
   if(!solo){const p=get(await call('sync',other),j);const shared=p.corroborated.find(z=>z.id===t.id);ok(shared&&!('claim' in shared)&&!('correction' in shared)&&!('evidenceOptions' in shared),'partner status alone shared');ok(!p.interviews.some(z=>z.id===t.id))}
  }
  for(const auth of new Set(users)){
   const state=await call('sync',auth)
   for(const spot of get(state,j).spots)if(!spot.found)await call('find',{...auth,index:j,spot:spot.id})
  }
  const wrong=await call('answer',{...x,index:j,values:['wrong']});eq(wrong.type,'error','old answer validation unchanged')
  const solved=await call('answer',{...x,index:j,values:books[caseId].acts[j].answers.map(a=>a.join(' '))});ok(get(solved,j).answers&&get(solved,j).interviews.every(t=>!t.active),'actual old answer solves; no extra required gate')
  eq((await call('interview',{...x,index:j,topic:topics[caseId][j][0].id})).type,'error','closed interview cannot mutate')
  if(j<3){await call('next',{...x,index:j});if(!solo)await call('next',{...y,index:j});const state=await call('sync',x);eq(state.pages.length,j+2);ok(state.pages[j].interviews.every(t=>t.challenged&&!t.active),'history retained')}
 }
}
const independentA=await call('create',{id:7,solo:true}),independentB=await call('create',{id:7,solo:true})
const first=topics[7][0][0];eq((await call('interview',{...credential(independentA),index:0,topic:first.id})).type,'room');ok(!findTopic(await call('sync',credential(independentB)),0,first.id).heard,'room isolation')
eq((await call('interview',{code:independentB.code,key:independentA.key,index:0,topic:first.id})).type,'error','wrong room key rejected')
const uncovered=books.findIndex((_,id)=>!topics[id]);const old=await call('create',{id:uncovered>=0?uncovered:0,solo:true});if(uncovered>=0)eq(old.pages[0].interviews,[]);else ok(!old.pages[0].interviews.some(t=>t.id===first.id),'cross-case topic not exposed');eq((await call('interview',{...credential(old),index:0,topic:first.id})).type,'error')
// Server data is never served as a direct resource; client module references
// only returned state, not authored claims, targets or answer arrays.
eq((await worker.fetch(new Request('http://localhost/interviews.json'),{DB})).status,404)
console.log(`PASS ${checks} exact interview checks: authentic prior clues, correct/incorrect/repeated challenge, private seats, reconnect, isolation, 8 additional acts across the final two existing cases, each solo/co-op; concurrent dedup and exact source provenance. Original checks separate.`)
