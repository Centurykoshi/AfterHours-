import fs from 'node:fs'
import assert from 'node:assert/strict'
import vm from 'node:vm'
const source=fs.readFileSync('play/client.ts','utf8')
const block=source.slice(source.indexOf('function safeReasoningHints('),source.indexOf('function journal(){',source.indexOf('function safeReasoningHints(')))
const ctx=vm.createContext({});vm.runInContext(block,ctx)
const books=JSON.parse(fs.readFileSync('cases.json','utf8'))
let count=0
for(const b of books)for(const a of b.acts)for(const filed of [0,1])for(let bought=0;bought<=3;bought++){
 ctx.a={fields:a.fields,rules:a.rules,spots:[{found:!!filed}],hints:a.hints.slice(0,bought)}
 const out=vm.runInContext('safeReasoningHints(a)',ctx)
 assert.equal(out.length,bought)
 for(const text of out){for(const raw of a.hints)assert(!text.includes(raw));assert(!text.includes('constructor'))}
 count++
}
assert(source.includes('Request reasoning hint · costs 15 completion points'))
assert(source.includes("send('hint',{count:a.hints.length})"))
assert(!source.includes("a.hints.map((x,i)=>'<p>"))
console.log('All '+count+' actual legacy prompt/count states PASS: no raw answer-like hint displayed, paid hint count/cost and server action preserved.')
