import './build.mjs'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const worker=(await import('./dist/server/index.js')).default
const sql=new DatabaseSync(':memory:');sql.exec(readFileSync('drizzle/0000_rooms.sql','utf8'))
const DB={prepare:q=>({bind:(...a)=>({run:()=>({meta:sql.prepare(q).run(...a)}),first:()=>sql.prepare(q).get(...a)})})}
const books=JSON.parse(readFileSync('cases.json','utf8'))
const call=async(type,m={})=>(await worker.fetch(new Request('http://localhost/action',{method:'POST',body:JSON.stringify({type,...m})}),{DB})).json()
const auth=(r,index=0)=>({code:r.code,key:r.key,index})
const uuid=()=>crypto.randomUUID()
const row=r=>JSON.parse(sql.prepare('SELECT state FROM rooms WHERE code=?').get(r.code).state)
let count=0;const eq=(a,b,msg)=>{assert.deepEqual(a,b,msg);count++};const ok=(x,msg)=>{assert.ok(x,msg);count++}
const accepted=(r,id)=>eq(r.noteReceipt,{id,accepted:true})
const rejected=r=>{eq(r.type,'error');ok(!('noteReceipt'in r))}
const initial=await call('create',{id:0,solo:false}),a=auth(initial),b=auth(await call('join',{code:a.code}));ok(!row(a).noteReceipts)
const id=uuid(),note={...a,text:'The timeline has a gap',noteId:id}
const first=await call('note',note);accepted(first,id);eq(first.notes,['A · The timeline has a gap']);ok(!('noteReceipts'in first))
const duplicates=await Promise.all(Array.from({length:30},()=>call('note',note)));for(const r of duplicates){accepted(r,id);eq(r.version,first.version);eq(r.notes.length,1)}
const prior=await call('sync',a);ok(!('noteReceipt'in prior)&&!('noteReceipts'in prior));eq(row(a).noteReceipts.length,1)
rejected(await call('note',{...note,text:'A different draft'}));eq((await call('sync',a)).version,first.version)
const otherId=uuid();accepted(await call('note',{...a,text:note.text,noteId:otherId}),otherId);eq((await call('sync',a)).notes.filter(x=>x==='A · '+note.text).length,2)
// Same UUID in a different authenticated seat is an independent request,
// not a readback of the other seat's private receipt.
const otherText='A separate witness source';accepted(await call('note',{...b,text:otherText,noteId:id}),id)
rejected(await call('note',{...b,text:note.text,noteId:id}));eq((await call('sync',a)).notes.length,3)
const [ca,cb]=await Promise.all([call('note',{...a,text:'One side',noteId:uuid()}),call('note',{...b,text:'Other side',noteId:uuid()})]);ok(ca.noteReceipt?.accepted&&cb.noteReceipt?.accepted);eq((await call('sync',a)).notes.length,5)
const legacy=await call('note',{...a,text:'Legacy note'});ok(!('noteReceipt'in legacy));eq(legacy.notes.length,6)
const pre=await call('sync',a)
for(const malformed of [{...note,noteId:'bad'},{...note,noteId:null},{...note,noteId:uuid(),text:' '},{...note,noteId:uuid(),text:'x'.repeat(501)},{...note,noteId:uuid(),index:-1},{...note,key:'wrong'}])rejected(await call('note',malformed))
eq((await call('sync',a)).version,pre.version)
const unrelated=auth(await call('create',{id:0,solo:true}));accepted(await call('note',{...unrelated,text:'Separate room',noteId:id}),id);eq((await call('sync',a)).notes.length,6)
for(const user of [a,b])for(const spot of (await call('sync',user)).pages[0].spots)await call('find',{...user,spot:spot.id})
ok((await call('answer',{...a,values:books[0].acts[0].answers.map(xs=>xs.join(' '))})).pages[0].answers)
await call('next',a);await call('next',b);const next=await call('sync',a);eq(next.pages.length,2)
const unsaved=uuid();rejected(await call('note',{...a,noteId:unsaved,text:'Unsent act-one draft'}));eq((await call('sync',a)).version,next.version)
rejected(await call('note',{...a,text:'Legacy stale draft'}));eq((await call('sync',a)).notes.length,6)
const replayAfterAdvance=await call('note',note);accepted(replayAfterAdvance,id);eq(replayAfterAdvance.version,next.version);eq(replayAfterAdvance.notes.length,6)
accepted(await call('note',{...a,index:1,noteId:unsaved,text:'Unsent act-one draft'}),unsaved);eq((await call('sync',b)).notes.length,7)
const joined=await call('join',a);ok(!('noteReceipt'in joined));eq(joined.notes.length,7)
// Permanent room-lifetime bounded receipts: old visible notes can expire from
// the ring but their exact accepted ID cannot append another copy.
const capped=auth(await call('create',{id:0,solo:true})),oldId=uuid()
for(let i=0;i<128;i++){const sentId=i===0?oldId:uuid();accepted(await call('note',{...capped,noteId:sentId,text:'Receipt '+i}),sentId)}
const cappedBefore=await call('sync',capped),stored=row(capped)
eq(stored.notes.length,60);eq(stored.noteReceipts.length,128);ok(stored.noteReceipts.every(x=>x.seat===0&&/^[a-f0-9]{64}$/.test(x.digest)&&!('text'in x)))
ok(!cappedBefore.notes.some(n=>n.endsWith('Receipt 0')));const late=await call('note',{...capped,noteId:oldId,text:'Receipt 0'});accepted(late,oldId);eq(late.version,cappedBefore.version);eq(late.notes,cappedBefore.notes)
rejected(await call('note',{...capped,noteId:uuid(),text:'129'}));eq((await call('sync',capped)).version,cappedBefore.version)
console.log(`PASS ${count} note receipt checks: committed ack only, stale/new vs accepted replay, simultaneous retries + seats, wrong ID/content/key, legacy current note, room-lifetime bounded hashes, old note retention.`)
