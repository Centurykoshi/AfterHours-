import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import {stripTypeScriptTypes} from 'node:module'
const code=fs.readFileSync('play/client.ts','utf8')
const actualCase=JSON.parse(fs.readFileSync('murder-case.json','utf8'))
const server=vm.createContext({murderCase:actualCase,Date});vm.runInContext(fs.readFileSync('murder-engine.js','utf8'),server)
const shape=actualCase.records.find(x=>x.detailOptions?.length>=2)
const i=shape.seat
const projection=({examined=false,recorded=false}={})=>{
 server.i=i;server.r={solo:false,points:recorded?5:0,born:0,code:'TEST88',keys:['owner-a','owner-b'],ready:[false,false],notes:[],storyState:{examined:examined?{[shape.id]:{at:Date.now(),by:i}}:{},records:recorded?{[shape.id]:{at:Date.now(),by:i}}:{},shared:[],inferences:{},votes:[null,null],review:null},solved:false}
 return vm.runInContext('murderView(r,i,1)',server)
}
let nodes={},speeches=[],requests=[],cues=[],result={type:'error',message:'Actual source differs'},last
class Node {
 constructor(tag){this.tag=tag;this.childNodes=[];this.style={};this.hidden=false;this.isConnected=true;this.attrs={};this.className='';this.textContent=''}
 set id(v){this._id=v;nodes[v]=this} get id(){return this._id}
 set innerHTML(html){this.html=html;for(const m of html.matchAll(/<([\w-]+)[^>]*id="([^"]+)"([^>]*)>/g)){const n=new Node(m[1]);n.id=m[2];n.hidden=m[3].includes('hidden');this.append(n)}}
 setAttribute(k,v){this.attrs[k]=v}
 append(n){this.childNodes.push(n)}
 before(n){}
 replaceChildren(){this.childNodes=[]}
 querySelectorAll(tag){return this.childNodes.filter(x=>x.tag===tag)}
 setPointerCapture(){}
}
const panel={open:true,classList:{add(){}},close(){this.open=false}}
const $=id=>nodes[id]||null
const escapeText=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const origin=projection(),examined=projection({examined:true}),filed=projection({examined:true,recorded:true})
const ctx=vm.createContext({room:examined,panel,$,document:{createElement:tag=>new Node(tag)},escapeText,storySame:r=>ctx.room.code===r.code&&ctx.room.seat===r.seat&&ctx.room.story.version===r.story.version,
 speech:(title,line,opts)=>{for(const el of Object.values(nodes))el.isConnected=false;nodes={};for(const id of ['responses','error']){const n=new Node('section');n.id=id}panel.open=true;speeches.push([title,line,opts])},
 send:async(...args)=>{requests.push(args);return result},fx:k=>cues.push(k),openStorySection:()=>{},origin,examined,filed,sourceId:shape.id})
const block=code.slice(code.indexOf('// World-originated examine receipts'),code.indexOf('function murderJournal(){'))
vm.runInContext(stripTypeScriptTypes(block),ctx)
const run=x=>vm.runInContext(x,ctx)
run('openStoryInspection(origin,examined,sourceId)')
assert($('story-inspection'));assert($('story-transcript').hidden)
assert.equal($('responses').querySelectorAll('button').length,1)
assert($('story-paper-back').hidden)
$('story-paper-well').onpointerdown({pointerId:1,clientX:100})
$('story-paper-well').onpointermove({pointerId:1,clientX:165})
$('story-paper-well').onpointerup({pointerId:1,clientX:165})
assert(!$('story-paper-back').hidden);assert(!$('story-transcript').hidden)
assert.equal($('responses').querySelectorAll('button').length,shape.detailOptions.length+1)
$('story-zoom-in').onclick();assert($('story-paper').style.transform.includes('scale(1.15)'))
$('story-reset').onclick();assert($('story-paper-back').hidden)
$('story-alt').onclick();assert(!$('story-paper-back').hidden)
await $('responses').querySelectorAll('button')[0].onclick()
assert.equal(requests.length,1);assert(requests[0][0]==='murder-record');assert.equal(requests[0][1].recordId,shape.id);assert.equal(requests[0][1].detail,examined.story.inspections[0].detailOptions[0].id);assert.equal(requests[0][2],true)
assert.equal(cues.length,0);assert($('story-inspection'),'wrong observation must stay open')
result={...filed,key:'not-the-current-key'}
await $('responses').querySelectorAll('button')[0].onclick();assert.equal(cues.length,0)
result=filed;await $('responses').querySelectorAll('button')[0].onclick();assert.deepEqual(cues,['find']);assert(speeches.at(-1)[0].startsWith('Record filed'))
ctx.room=filed;run('openStoryInspection(origin,filed,sourceId)')
assert(!$('story-transcript').hidden);assert.equal($('responses').querySelectorAll('button').length,2)
const count=speeches.length
ctx.room={...filed,seat:1-i};run('openStoryInspection(origin,examined,sourceId)');assert.equal(speeches.length,count)
console.log('Physical UI source-executed DOM adapter PASS: actual projected source, horizontal drag flips, exact transcript/choices only after reveal, zoom/reset/read alt, stale/error receipts no success, matching filed receipt, review mode, cross-seat blocked. No browser/device claim.')
