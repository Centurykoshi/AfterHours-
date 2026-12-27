import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import {stripTypeScriptTypes} from 'node:module'
// Actual source helpers, with recording DOM/storage fixtures. This is not
// browser rendering, hardware keyboard/touch or an audible playback test.
const source=stripTypeScriptTypes(fs.readFileSync('play/client.ts','utf8'))
const start=source.indexOf('const defaultAccess'),end=source.indexOf('function tell(',start)
assert(start>=0&&end>start)
const values={},session={},nodes={},events={}
const storage=obj=>new Proxy(obj,{get:(o,k)=>k==='removeItem'?id=>delete o[id]:o[k]})
const root={dataset:{},style:{setProperty:(k,v)=>root.style[k]=v}}
const doc={hidden:false,documentElement:root,addEventListener:(name,fn)=>events[name]=fn}
const element=(id)=>nodes[id]??={hidden:true,textContent:'',value:'',checked:false}
let captured='',now=1000,room={code:'ROOMQA',seat:0,id:0,pages:[{spots:[{id:0,found:false},{id:4,found:false}]}]}
const context={localStorage:storage(values),sessionStorage:storage(session),document:doc,room,Math,Number,JSON,Set,Date:{now:()=>now},
 $:element,clearTimeout:()=>{},setTimeout:()=>1,tell:t=>{captured=t},
 place:(_,id)=>id===0?'Marigold Villa · Desk':'Clock House · Radio',
 mapData:()=>({area:-1}),panel:{close(){}},show:(_kind,html)=>{captured=html}}
vm.createContext(context)
vm.runInContext(source.slice(start,end)+';globalThis.h={parseAccessPrefs,setAccessPrefs,showCue,tutorialStart,tutorialActive,tutorialStop,tutorialOpenedJournal,guideStage,guideReviewSnapshot,tutorialInline,updateTutorial,replayHelp,settings};',context)
const h=context.h
assert.equal(root.dataset.uiScale,'100');assert.equal(root.dataset.highContrast,'false')
assert.equal(h.parseAccessPrefs({scale:999,contrast:'true',captions:'yes'}).scale,100)
h.setAccessPrefs({scale:130,contrast:true,captions:true})
assert.equal(root.dataset.uiScale,'130');assert.equal(root.style['--ui-type-scale'],'1.3');assert.equal(root.dataset.highContrast,'true')
assert.equal(JSON.parse(values['quay.accessibility']).captions,true)
assert(h.showCue('door'));assert.equal(nodes['audio-caption'].textContent,'[ Door opens or closes ]')
assert.equal(h.showCue('door'),false);now+=600;assert(h.showCue('door'))
assert(h.showCue('glass'));assert.equal(nodes['caption-live'].textContent,'Collision · Glass breaks')
assert.equal(h.showCue('random'),false);doc.hidden=true;assert.equal(h.showCue('find'),false);doc.hidden=false
h.setAccessPrefs({scale:115,contrast:false,captions:false});assert(nodes['audio-caption'].hidden);assert.equal(h.showCue('find'),false)
h.settings();assert(captured.includes('Accessibility &amp; help')||captured.includes('Accessibility & help'))
nodes['ui-scale'].value='130';nodes['ui-contrast'].checked=true;nodes['ui-captions'].checked=true;nodes['ui-scale'].onchange()
assert.equal(root.dataset.uiScale,'130');assert.equal(root.dataset.highContrast,'true');assert(h.showCue('find'))
nodes['settings-reset'].onclick();assert.equal(root.dataset.uiScale,'100');assert.equal(root.dataset.highContrast,'false')
assert(h.tutorialStart(room,false,false));assert(h.tutorialActive(room))
assert.equal(h.guideStage(room,-1).kind,'walk');assert.equal(h.guideStage(room,1).kind,'inspect')
assert(!h.guideStage(room,1).body.includes('Radio'));assert(h.guideStage(room,1).body.includes('E / Interact'))
assert.equal(h.guideStage(room,2).kind,'walk') // wrong house cannot fake progress
room.pages[0].spots[0].found=true
assert.equal(h.guideStage(room,0).kind,'journal')
const inline=h.tutorialInline(room);assert(inline.includes('Skip guide'));assert.equal(h.guideStage(room,0).kind,'review')
session['bookROOMQA-0-1']=JSON.stringify({pins:[4],checked:[]})
assert.equal(h.guideStage(room,0).kind,'review') // pinning unsearched clue is insufficient
session['bookROOMQA-0-1']=JSON.stringify({pins:[4,0],checked:[]})
assert.equal(h.guideStage(room,0).kind,'done')
h.updateTutorial();assert(!h.tutorialActive(room));assert.equal(values['quay.first-room-guide.v1'],'completed');assert(nodes.coach.hidden)
const other={...room,code:'NEXTQA'}
assert.equal(h.tutorialStart(other,false,false),false)
assert(h.tutorialStart(room,true));assert.equal(h.guideStage(room,0).kind,'journal') // replay doesn't reset discoveries
h.tutorialOpenedJournal(room);assert.equal(h.guideStage(room,0).kind,'review')
session['bookROOMQA-0-1']=JSON.stringify({pins:[4],checked:[0]})
assert.equal(h.guideStage(room,0).kind,'done');h.tutorialStop(room,'skipped')
assert.equal(values['quay.first-room-guide.v1'],'skipped')
assert.equal(h.tutorialStart(other,false,false),false)
assert(h.tutorialStart(room,true));h.tutorialOpenedJournal(room);assert(h.tutorialStart(room,false,true));assert.equal(h.guideStage(room,0).kind,'review') // restored manual guide
// Physical audio implementation emits actual event-only captions even muted;
// no audio backend is exercised, no external requests or music fetched.
const audio=stripTypeScriptTypes(fs.readFileSync('play/audio.ts','utf8')).replace(/export function /g,'function ')
const cues=[]
class FakeAudio{constructor(src){this.src=src;this.paused=true;this.volume=0}pause(){}play(){return Promise.resolve()}}
class FakeEvent{constructor(name,options){this.type=name;this.detail=options.detail}}
const control={setAttribute(){},addEventListener(){},contains(){return false}}
const audioDoc={hidden:false,getElementById:()=>control,addEventListener(){},dispatchEvent:e=>{assert.equal(e.type,'quay:cue');cues.push(e.detail)}}
const audioCtx={localStorage:{sound:'off'},document:audioDoc,Audio:FakeAudio,CustomEvent:FakeEvent}
vm.createContext(audioCtx)
vm.runInContext(audio+';fx("door");fx("find");fx("solve");fx("paper");fx("step");crash(8,true);crash(3,false);',audioCtx)
assert.deepEqual(cues,['door','find','solve','paper','glass','crash'])
const css=fs.readFileSync('public/index.html','utf8')
assert(css.includes('artifact-comparison{grid-template-columns:1fr}'))
assert(css.includes('aria-live="polite"')&&css.includes('data-high-contrast="true"'))
function luminance(hex){const c=hex.match(/.{2}/g).map(x=>parseInt(x,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*c[0]+.7152*c[1]+.0722*c[2]}
for(const [a,b] of [['071820','ffffff'],['fffbea','181d18'],['fffbea','333b33']]){const v=[luminance(a),luminance(b)].sort((x,y)=>y-x);assert((v[0]+.05)/(v[1]+.05)>4.5)}
console.log('K10 actual-source state checks passed (entry, found, journal, genuine review, skip/replay/resume); K06 preference/control/caption-before-mute and contrast checks passed. Browser/device/media playback pending.')
