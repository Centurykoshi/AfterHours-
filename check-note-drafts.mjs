import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import {webcrypto} from 'node:crypto'
import {stripTypeScriptTypes} from 'node:module'
// Execute the real draft/receipt helper block, not a reimplementation.
// This proves the data gate without claiming actual browser rendering.
const source=stripTypeScriptTypes(fs.readFileSync('play/client.ts','utf8'))
const start=source.indexOf('const noteDraftMemory'),end=source.indexOf('function notes(){',start)
assert(start>=0&&end>start)
const values={}
const context={crypto:webcrypto,sessionStorage:new Proxy(values,{get:(o,k)=>k==='removeItem'?id=>delete o[id]:o[k]}),Map,JSON}
vm.createContext(context)
vm.runInContext(source.slice(start,end)+';globalThis.h={readNoteDraft,editNoteDraft,prepareNoteDraft,confirmedNoteReceipt,clearConfirmedNote};',context)
const h=context.h,room={code:'QACODE',seat:0,pages:[{}]},next={...room,pages:[{},{}]},other={...room,seat:1}
const legacy='bookQACODE-1draft'
values[legacy]='old unsent message'
assert.equal(h.readNoteDraft(room).text,'old unsent message')
const draft=h.prepareNoteDraft(room,'old unsent message')
assert.match(draft.id,/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/)
assert.equal(h.prepareNoteDraft(room,draft.text).id,draft.id)
assert.equal(h.prepareNoteDraft(next,draft.text).id,draft.id)
assert.equal(h.readNoteDraft(next).text,draft.text)
assert.equal(h.confirmedNoteReceipt({type:'room'},draft.id),false)
assert.equal(h.confirmedNoteReceipt({type:'room',noteReceipt:{accepted:true}},undefined),false)
assert.equal(h.confirmedNoteReceipt({type:'error'},draft.id),false)
assert.equal(h.confirmedNoteReceipt({type:'room',noteReceipt:{id:'wrong',accepted:true}},draft.id),false)
assert.equal(h.confirmedNoteReceipt({type:'room',noteReceipt:{id:draft.id,accepted:false}},draft.id),false)
assert.equal(h.confirmedNoteReceipt({type:'room',noteReceipt:{id:draft.id,accepted:true}},draft.id),true)
assert.equal(h.readNoteDraft(next).text,draft.text) // status alone doesn't clear.
h.editNoteDraft(next,'edited while request was pending')
assert.equal(h.clearConfirmedNote(next,draft),false)
assert.equal(h.readNoteDraft(next).text,'edited while request was pending')
const revised=h.prepareNoteDraft(next,'edited while request was pending')
assert.notEqual(revised.id,draft.id)
assert.equal(h.clearConfirmedNote(other,revised),false)
assert.equal(h.readNoteDraft(other).text,'')
assert.equal(h.clearConfirmedNote(next,revised),true)
assert.equal(h.readNoteDraft(room).text,'')
assert.equal(values[legacy],'old unsent message') // changed legacy text retained, not silently deleted.
const repeated=h.prepareNoteDraft(next,'edited while request was pending')
assert.notEqual(repeated.id,revised.id) // repeated intentional message gets fresh ID.
const newRoom={code:'NEWQA0',seat:0,pages:[{},{}]}
values['bookNEWQA0-1draft']='prior act text'
const migrated=h.prepareNoteDraft(newRoom,h.readNoteDraft(newRoom).text)
assert.equal(migrated.text,'prior act text')
assert(h.clearConfirmedNote(newRoom,migrated))
assert.equal(values['bookNEWQA0-1draft'],undefined)
assert.equal(h.readNoteDraft(newRoom).text,'')
const retry=h.prepareNoteDraft(room,'retry after timeout')
const context2={...context,Map,JSON}
vm.createContext(context2);vm.runInContext(source.slice(start,end)+';globalThis.h={readNoteDraft,prepareNoteDraft,confirmedNoteReceipt,clearConfirmedNote};',context2)
assert.equal(context2.h.prepareNoteDraft(next,'retry after timeout').id,retry.id)
assert(context2.h.clearConfirmedNote(next,retry))
console.log('Native client note draft proof: stale-act/error/no receipt preserve; exact UUID receipt clears only unchanged text; retry/reopen retains ID, separate room/seat, legacy recovery, intentional duplicates receive new IDs.')
