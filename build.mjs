import {stripTypeScriptTypes} from "node:module"
import fs from 'node:fs'
const read=f=>fs.readFileSync(f,'utf8')
const files={'/updates':read('public/updates.html'),'/':read('public/index.html')}
for(const k of ['client','room-text','vehicle-collision','vehicle-visuals','lighting','venues','towers','audio','world','murder-scene','render','three.module','three.core'])files['/'+k+'.js']=k.startsWith('three')?read('play/'+k+'.js'):stripTypeScriptTypes(read('play/'+k+'.ts'))
for(const name of ['case-adapter','strip-table','pending-seat-claim'])files['/'+name+'.mjs']=read('play/'+name+'.mjs')
for(const name of ['door','quay','broadcast'])files['/'+name+'.mp3']=fs.readFileSync('play/'+name+'.mp3').toString('base64')
files['/credits.txt']=read('play/LUCIDE-LICENSE.txt')+'\n'+read('play/THREE-LICENSE.txt')
fs.mkdirSync('dist/server',{recursive:true})
fs.mkdirSync('dist/.openai',{recursive:true})
if(fs.existsSync('.openai/hosting.json'))fs.copyFileSync('.openai/hosting.json','dist/.openai/hosting.json')
fs.writeFileSync('dist/server/index.js','const books='+read('cases.json')+';const interviews='+read('interviews.json')+';const murderCase='+read('murder-case.json')+';const files='+JSON.stringify(files)+';\n'+read('murder-engine.js')+'\n'+read('worker.js'))
