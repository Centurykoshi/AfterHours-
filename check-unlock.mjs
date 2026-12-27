import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
const s=fs.readFileSync('play/client.ts','utf8')
const unlock=s.match(/const unlocked=i=>[^\n]+/)[0]
const localStorage={},cases={length:10};const context=vm.createContext({$:id=>{assert.equal(id,'cases');return cases},localStorage})
vm.runInContext(unlock,context)
for(const saved of [false,true]){
 if(saved){localStorage.solved0='1';localStorage.caseIndex=7;localStorage.solved3='1'}
 for(let i=0;i<10;i++)assert(vm.runInContext('unlocked('+i+')',context))
 for(const i of [-1,10,99,1.5])assert(!vm.runInContext('unlocked('+i+')',context))
}
assert(s.includes("sessionStorage[k]"));assert(s.includes("send('create',{id:$('cases').selectedIndex,avatar,solo:id==='solo'})"))
assert(!s.includes("Locked · Solve case"))
console.log('Source-executed menu admission: all 10 cases enabled for fresh/used saves, invalid indices denied, selected solo/host case and resume unchanged.')
