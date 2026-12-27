import {readFileSync,readdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {stripTypeScriptTypes} from 'node:module'
import vm from 'node:vm'
const read=p=>readFileSync(p,'utf8')
const cues=JSON.parse(read('play/cues.json'))
const files=readdirSync('play/voices').filter(f=>f.endsWith('.mp3')).map(x=>x.slice(0,-4))
const records=JSON.parse(read('murder-case.json')).records.filter(r=>r.kind==='testimony')
const ids=[...Object.values(cues),'m1_narrator_brief',...records.map(r=>'m1_testimony_'+r.id)]
assert.equal(new Set(ids).size,40)
assert.deepEqual(files.sort(),ids.sort())
const played=[],handlers={},button={getAttribute:()=> 'true',addEventListener:(k,fn)=>handlers[k]=fn}
class Audio{
 constructor(src){this.src=src}
 play(){played.push(this.src);return Promise.resolve()}
 pause(){this.paused=true}
 removeAttribute(){}
}
const doc={documentElement:{setAttribute(){},removeAttribute(){}},getElementById:()=>button,createElement:()=>({dataset:{}}),addEventListener:(k,fn)=>handlers[k]=fn}
const ctx=vm.createContext({Audio,document:doc,window:{addEventListener(){}},stopReading(){},cues,files,localStorage:{}})
vm.runInContext(stripTypeScriptTypes(read('play/recordings.ts')).replace(/^import .*$/gm,'').replaceAll('export function','function'),ctx)
const parent={append(b){this.b=b}}
for(const id of ids){
 const line=Object.keys(cues).find(l=>cues[l]===id)
 if(id.startsWith('ui_'))ctx.announce(line)
 else{
  if(line)assert(ctx.recordedLine(parent,line))
  else assert(ctx.voiceButton(parent,id))
  parent.b.onclick()
  assert.equal(parent.b.textContent,'Stop voice')
  parent.b.onclick()
  assert.equal(parent.b.textContent,'Listen')
 }
 assert.equal(played.at(-1),'/voices/'+id+'.mp3')
 ctx.stopRecording()
}
assert.equal(played.length,40)
assert.equal(ctx.recordedLine(parent,'Not a recorded line'),false)
ctx.localStorage['quay.spokenCues']='no'
ctx.announce('Connection interrupted. Please retry.')
assert.equal(played.length,40)
console.log('40 original voice files matched. Playback paths, toggles and disabled alerts passed.')
const lines=Object.keys(cues).filter(k=>cues[k].startsWith('ambient_'))
for(const line of lines){
 assert(ctx.recordedLine(parent,line,true))
 assert.equal(played.at(-1),'/voices/'+cues[line]+'.mp3')
 assert.equal(parent.b.textContent,'Stop voice')
}
ctx.stopRecording()
assert.equal(played.length,61)
ctx.localStorage.sound='off'
ctx.recordedLine(parent,lines[0],true)
ctx.localStorage.sound='on'
ctx.localStorage['quay.autoDialogue']='no'
ctx.recordedLine(parent,lines[0],true)
assert.equal(played.length,61)
parent.b.onclick()
assert.equal(played.length,62)
const spoken=[]
const speechSynthesis={getVoices:()=>['A','B','C'].map(name=>({name,lang:'en-US',localService:true})),cancel(){},speak:line=>spoken.push(line)}
const speechContext=vm.createContext({enabled:true,document:doc,window:{speechSynthesis,SpeechSynthesisUtterance:class{constructor(text){this.text=text}}}})
const src=read('play/audio.ts')
vm.runInContext(stripTypeScriptTypes(src.slice(src.indexOf('let reading=null'))).replaceAll('export function','function'),speechContext)
for(const name of ['Meera','Meera · The missing bell','Roshan']){
 const line='The radio host keeps asking about a bicycle. Try pressing R.'
 assert(speechContext.readAloud(line,()=>{},name))
 assert.equal(spoken.at(-1).text,line)
}
assert.equal(spoken[0].voice.name,spoken[1].voice.name)
assert.equal(spoken[0].pitch,spoken[1].pitch)
assert.notEqual(spoken[0].pitch,spoken[2].pitch)
console.log('Exact NPC lines, automatic speech, opt-out, mute, replay and speaker consistency passed')
