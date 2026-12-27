import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
import {runInNewContext} from 'node:vm'
const source=name=>stripTypeScriptTypes(readFileSync(new URL('../play/'+name+'.ts',import.meta.url),'utf8')).replace(/^import .*$/gm,'').replaceAll('export ','')
let now=100000,task,mode='present',closed=0,stopped=0
const els={},events={},track={enabled:true,stop(){stopped++}}
class RTCPeerConnection{
 connectionState='connected'
 addTrack(){}
 close(){closed++}
}
class AudioContext{async resume(){}async close(){}}
const env={crypto,AbortSignal,RTCPeerConnection,AudioContext,isSecureContext:true,
 Date:{now:()=>now},setTimeout(fn,t){task=()=>{now+=t;return fn()}},clearTimeout(){task=null},
 window:{RTCPeerConnection,addEventListener(k,f){events[k]=f}},
 document:{addEventListener(){},getElementById:k=>els[k]??={append(){},setAttribute(){},dataset:{}},createElement:()=>({setAttribute(){},async play(){}})},
 identity:async()=>({pub:'mock'}),
 fetch:async()=>{
  if(mode==='offline')throw Error('offline')
  return {ok:true,json:async()=>mode==='replaced'?{type:'error',message:'Call changed'}:{type:'call',peer:mode==='present'?{token:'other'}:null,stale:mode==='stale'}}
 }}
runInNewContext(source('call'),env)
const flush=()=>new Promise(setImmediate)
env.setupCall({seat:1},{getUserMedia:async()=>({getAudioTracks:()=>[track],getTracks:()=>[track]})})
await els.joincall.onclick()
await flush()
assert.equal(els['call-state'].textContent,'Voice connected')
mode='stale'
await task()
assert.equal(closed,0)
mode='offline'
for(let i=0;i<9;i++)await task()
assert.equal(stopped,0)
assert.equal(closed,0)
mode='present'
events.online()
await flush()
assert.equal(els['call-state'].textContent,'Voice connected')
mode='leave'
await task()
assert.equal(closed,1)
mode='present'
await task()
mode='replaced'
await task()
assert.equal(stopped,1)
assert.equal(els['call-state'].textContent,'Voice opened on another tab.')
assert.equal(task,null)
console.log('Voice recovery, leave and replacement passed')
const relayEnv={crypto,atob,btoa,Uint8Array}
runInNewContext(source('relay'),relayEnv)
const me=await relayEnv.identity(),peer=await relayEnv.identity()
const node={connect(){},disconnect(){},gain:{}}
const ctx={sampleRate:8000,createGain:()=>node,createMediaStreamSource:()=>node,createScriptProcessor:()=>node}
let serial=0
const batches=[]
for(const count of [4,1]){
 const link=await relayEnv.startRelay(ctx,{},me.privateKey,peer.pub,async frames=>{batches.push(Array.from(frames,f=>f.seq));return []},()=>{},()=>++serial)
 for(let i=0;i<count;i++){
  node.onaudioprocess({inputBuffer:{getChannelData:()=>new Float32Array(2400)}})
  for(let j=0;j<100&&batches.length<serial;j++)await new Promise(r=>setTimeout(r,2))
 }
 link.close()
}
assert.deepEqual(batches,[[1],[1,2],[1,2,3],[2,3,4],[5]])
console.log('Relay history and restart sequence passed')
