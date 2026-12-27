import {stripTypeScriptTypes} from 'node:module'
import fs from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
for(const name of ['world','audio','client']){
 const src=stripTypeScriptTypes(fs.readFileSync('play/'+name+'.ts','utf8'))
 new vm.SourceTextModule(src)
}
const cues=[],listeners={},loads=[],media=[]
const control={setAttribute(){},contains(){return false},addEventListener(type,f){this.extra=f},click(){this.onclick();this.extra()}}
const doc={hidden:false,getElementById:id=>id==='sound'?control:{dataset:{}},addEventListener:(k,v)=>listeners[k]=v,dispatchEvent:e=>cues.push(e.detail)}
class Media{constructor(src){this.src=src;this.paused=true;media.push(this)}play(){this.paused=false;return Promise.resolve()}pause(){this.paused=true}}
const param=()=>({value:0,setTargetAtTime(v){this.value=v},setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}})
const node=()=>({connect(n){return n},start(){},stop(){},playbackRate:param(),gain:param(),frequency:param(),Q:param()})
class Context{
 currentTime=1;sampleRate=44100;state='running'
 createGain=node;createOscillator=node;createBufferSource=node;createBiquadFilter=node
 createBuffer(n,len){return {getChannelData:()=>new Float32Array(len)}}
 async decodeAudioData(bytes){assert(bytes.length>1000);return {}}
 async suspend(){this.state='suspended'}
 async resume(){this.state='running'}
}
const sandbox=vm.createContext({document:doc,window:{},Audio:Media,AudioContext:Context,localStorage:{},CustomEvent:class{constructor(n,o){this.detail=o.detail}},fetch:async url=>{loads.push(url);return {ok:true,arrayBuffer:async()=>fs.readFileSync('play'+url)}}})
const run=code=>vm.runInContext(code,sandbox)
run(stripTypeScriptTypes(fs.readFileSync('play/audio.ts','utf8')).replaceAll('export function','function'))
listeners.pointerdown()
for(const k of 'door paper stamp pencil find solve step cat dog park bike start stand passing skid horn rock bath brush sleep repair radio chat pin ring talk'.split(' '))run("fx('"+k+"');context.currentTime+=2")
run("crash(11,true);engine(3,true);surroundings(true,false,1,1);context.currentTime++;surroundings(true,true,0,0);tune()")
await new Promise(r=>setTimeout(r,5))
assert.equal(new Set(loads).size,8);assert.equal(loads.length,8)
assert.equal(run("beds.get('birds').gain.value"),0)
assert.ok(run("beds.get('night').gain.value")>0)
assert(!media[2].paused)
doc.hidden=true;listeners.visibilitychange();assert(media.every(m=>m.paused));assert.equal(run("context.state"),"suspended")
doc.hidden=false;listeners.visibilitychange();assert(!media[2].paused)
control.click();assert(media.every(m=>m.paused));assert.equal(run("context.state"),"suspended")
run("fx('cat')");assert.equal(cues.at(-1),'cat')
control.click();assert.equal(run("context.state"),"running")
console.log('Passed',loads.length,'cached clips,',cues.length,'cue events, daylight swap, radio, visibility and mute')
