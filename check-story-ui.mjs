import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import {stripTypeScriptTypes} from 'node:module'
import {pathToFileURL} from 'node:url'
import path from 'node:path'
const root=path.dirname(new URL(import.meta.url).pathname),source=fs.readFileSync(root+'/play/client.ts','utf8')
const compiled=stripTypeScriptTypes(source)
const murderCase=JSON.parse(fs.readFileSync(root+'/murder-case.json','utf8'))
const engine=vm.createContext({murderCase,Date});vm.runInContext(fs.readFileSync(root+'/murder-engine.js','utf8'),engine)
const venuesCode=stripTypeScriptTypes(fs.readFileSync(root+'/play/venues.ts','utf8'))
const venues=(await import('data:text/javascript;base64,'+Buffer.from(venuesCode).toString('base64'))).venues
const projection=(seat=0,solo=false,acquired=[],seen=[],shared=[],formed=[],closed=false)=> {
 const raw={solo,points:0,id:9,born:0,code:'TEST42',keys:['seat0','seat1'],ready:[false,false],notes:[],storyState:{examined:Object.fromEntries(seen.map(id=>[id,{at:Date.now(),by:seat}])),records:Object.fromEntries(acquired.map(id=>[id,{at:Date.now(),by:murderCase.records.find(e=>e.id===id).seat}])),shared,inferences:Object.fromEntries(formed.map(id=>[id,{recordIds:[],at:Date.now(),by:seat}])),votes:[null,null],review:null},solved:closed}
 engine.r=raw;engine.i=seat;return vm.runInContext('murderView(r,i,1)',engine)
}
let html='',nodes={},sent=[],traveled=[],tells=[],scopeCount=0
const pageNode={scrollTop:0,querySelectorAll:()=>[]}
const $=id=>nodes[id]||null
const store={}
const context=vm.createContext({room:null,venues,sessionStorage:store,mode:'journal',panel:{open:true,close(){this.open=false},classList:{add(){}}},escapeText:s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'),mapData:()=>({area:-1}),map:()=>{},quit:()=>{},setWaypoint:x=>traveled.push(['waypoint',x.x,x.z]),travel:(x,z)=>{traveled.push(['travel',x,z]);return true},tell:s=>tells.push(s),fx:()=>{},send:(...args)=>{sent.push(args);return true},$:id=>$(id),show:(kind,h)=>{
 html=h;nodes={bookbody:pageNode,error:{textContent:''}};for(const m of h.matchAll(/id="(sb\d+)"/g))nodes[m[1]]={onclick:null}
 if(h.includes('id="story-vote"')){
 const fields=[...h.matchAll(/data-vote-field="([^"]+)"/g)].map(m=>({dataset:{voteField:m[1]},value:''}))
 const proofs=[...h.matchAll(/data-proof-id="([^"]+)"/g)].map(m=>({dataset:{proofId:m[1]},checked:false}))
 nodes['story-vote']={fields,proofs,querySelectorAll:q=>q==='[data-vote-field]'?fields:proofs}
 }
},Date,console})
const block=source.slice(source.indexOf('// Story UI consumes'),source.indexOf('function journal(){',source.indexOf('// Story UI consumes')))
vm.runInContext(stripTypeScriptTypes(block),context)
const run=s=>vm.runInContext(s,context)
const show=(section)=>run('openStorySection('+JSON.stringify(section)+')')
const click=label=> {const m=[...html.matchAll(/<button[^>]*id="(sb\d+)"[^>]*>([^<]*)<\/button>/g)].find(x=>x[2]===label);assert(m,'Button not rendered: '+label);$(m[1]).onclick()}
context.room=projection()
show('Case')
assert(html.includes('Nera Vale'));assert(html.includes('Review known locations'));assert(!html.includes('Travel to this lead'));assert(!html.includes('detailAnswer'))
const next=context.room.story.resources[0],loc=context.room.story.locations.find(l=>l.id===next.location),venue=venues.find(v=>v.id===(loc.parentArea??loc.area))
assert(!html.includes(context.escapeText(next.title)),'automatic missing-source title leaked');click('Review known locations');assert(html.includes(context.escapeText(loc.title)));const manual=run('storyDestination(room,room.story.locations.find(l=>l.id==='+JSON.stringify(loc.id)+'))');run('storyGo(room,'+JSON.stringify(next.location)+')');assert.deepEqual(traveled.at(-1),['travel',venue.x,venue.z+4.26]);assert.equal(manual.x,venue.x)
const own=murderCase.records.find(e=>e.seat===0),other=murderCase.records.find(e=>e.seat===1)
context.room=projection(0,false,[],[own.id])
show('Evidence')
assert(!html.includes(context.escapeText(own.text)),'unfiled inspection leaked')
assert(!html.includes(context.escapeText(other.text)),'other seat leaked')
context.origin=projection(0,false);context.receipt=context.room;context.sourceId=own.id
assert.equal(run('storyInspectionFromReceipt(origin,receipt,sourceId).source.id'),own.id)
context.otherReceipt=projection(1,false,[],[other.id]);assert.equal(run('storyInspectionFromReceipt(origin,otherReceipt,sourceId)'),null)
context.fakeReceipt={...context.receipt,key:'wrong'};assert.equal(run('storyInspectionFromReceipt(origin,fakeReceipt,sourceId)'),null)
context.badReceipt={...context.receipt,story:{...context.receipt.story,inspections:[]}};assert.equal(run('storyInspectionFromReceipt(origin,badReceipt,sourceId)'),null)

assert(!html.includes(context.escapeText(own.title)),'unfiled exact clue item appeared');assert(html.includes('sources remain unfiled'))
context.room=projection(0,false,[own.id,other.id],[],[])
show('Evidence')
assert(html.includes(context.escapeText(own.text)));assert(!html.includes(context.escapeText(other.text)))
click('Pin');assert(run('readStoryUi(room).pins.includes('+JSON.stringify(own.id)+')'))
click('Share with partner');assert.equal(sent.at(-1)[0],'murder-share')
show('Connections')
const first=context.room.story.conclusions.find(c=>!c.tool&&!c.requires?.length)
assert(first);click('Choose records')
assert(!html.includes('Select this record'),'unshared records appeared as usable evidence')
context.room=projection(0,false,[own.id,other.id],[],[own.id,other.id])
show('Connections')
assert(html.includes('Select this record'));click('Select this record');click('Test this connection')
assert.equal(sent.at(-1)[0],'murder-connect')
assert.equal(sent.at(-1)[1].conclusionId,first.id);assert(sent.at(-1)[1].recordIds.length===1)
show('Accuse');assert(html.includes('Establish the required findings first'));assert(!html.includes('Submit accusation'))
show('Places');assert(html.includes('Grand Cinema lobby'));assert(html.includes('Quay Library lobby'))
context.room=projection(1,false,[own.id,other.id],[],[])
show('Evidence');assert(!run('readStoryUi(room).pins.includes('+JSON.stringify(own.id)+')'));assert(html.includes(context.escapeText(other.text)));assert(!html.includes(context.escapeText(own.text)))
assert(!html.includes('Read resolution'))
// Formed required evidence unlocks accusations even with optional resources unfiled.
context.room=projection(0,true,[],[],[],murderCase.accusation.requiredProof)
assert(context.room.story.resources.some(e=>!e.collected))
assert.equal(run('storyPlan(room).section'),'Accuse');show('Case')
assert(html.includes('Prepare accusation'));assert(!html.includes('Travel to this lead'))
show('Accuse')
const form=$('story-vote');assert(form)
for(const f of form.fields){f.value=context.room.story.accusation.fields.find(e=>e.id===f.dataset.voteField).options[0].id;f.onchange()}
const before=sent.length;form.onsubmit({preventDefault(){}});assert.equal(sent.length,before)
for(const p of form.proofs){p.checked=true;p.onchange()}
form.onsubmit({preventDefault(){}});assert.equal(sent.at(-1)[0],'murder-vote')
assert.equal(sent.at(-1)[1].proofIds.length,murderCase.accusation.requiredProof.length)
// Closed projection reveals resolution only after genuine server status.
context.room=projection(0,true,[],[],[],murderCase.accusation.requiredProof,true)
assert.equal(run('storyPlan(room).section'),'Resolution');show('Resolution');assert(html.includes('Case closed'))

const stub=run('storyDestination(room,room.story.locations.find(l=>l.id==="office"))');const cinema=venues.find(v=>v.id===4);assert.equal(stub.x,cinema.x);assert.equal(stub.z,cinema.z+4.26)
// Late story events must not use generic act/puzzle branch. No private case data imports.
assert(source.includes('if(room?.story)return openStorySection'));assert(!source.includes("'Investigate '+place(r.id,lead.id)"));assert(!source.includes("'Search '+place(room.id,clue.id)"));assert(!source.includes('Travel to lead'));assert(!source.includes('Your case file points to '));assert(!source.includes('Last time I saw the inspector'));assert(source.includes('rawResponse?payload:accepted'));assert(source.includes("import('./case-adapter.mjs')"));assert(!block.slice(block.indexOf('function murderJournal')).includes('story.inspections'));assert(!block.includes('murderCase'))
console.log('Actual story projection + executed UI fixture PASS: acquired-only text, private seat draft, real venue route, no unshared connection, confirmed action contracts, required proof, closed-state gate. Source compile PASS; no browser claim.')
