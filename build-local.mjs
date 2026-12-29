// Public Vercel solo build. No DB, network API, externally hosted assets, or
// private site configuration. Rules are the exact existing worker function.
import {stripTypeScriptTypes} from 'node:module'
import {readFileSync,writeFileSync,mkdirSync,copyFileSync,readdirSync,rmSync} from 'node:fs'
import {createHash} from 'node:crypto'
const read=f=>readFileSync(f,'utf8')
const root='dist/public';mkdirSync(root,{recursive:true})
const modules=['sources','studio','career','atmosphere','watch','client','call','relay','room-text','online-session','local-action','local-storage','vehicle-collision','vehicle-visuals','murder-scene','lighting','venues','towers','field','bench','audio','recordings','world','render','three.module','three.core']
for(const k of modules){const data=k.startsWith('three')?read('play/'+k+'.js'):stripTypeScriptTypes(read('play/'+k+'.ts'));writeFileSync(root+'/'+k+'.js',data)}
for(const name of ['career-rules','watch-rules','case-adapter','strip-table','pending-seat-claim'])copyFileSync('play/'+name+'.mjs',root+'/'+name+'.mjs')
const worker=read('worker.js'), marker='\nexport default {async fetch(request,env){'
if(worker.split(marker).length!==2)throw Error('Worker entry changed; review exact rules export.')
writeFileSync(root+'/local-rules.js','const books='+read('cases.json')+';const interviews='+read('interviews.json')+ ';const murderCase='+read('murder-case.json')+';\n'+read('server/case-library.mjs').split('export {')[0]+'\nconst catalog=[...books,murderCase,...newStories];\n'+read('murder-engine.js')+'\n'+read('murder-save-validator.js')+'\n'+worker.split(marker)[0]+'\nexport {processAction,validSoloCaseExtension}; export const caseCount=catalog.length; export {progressFields};\n')
for(const name of ['index','updates'])copyFileSync('public/'+name+'.html',root+'/'+name+'.html')
writeFileSync(root+'/index.html',read('public/index.html').replace('</title>',' · Voices by elevenlabs.io</title>').replace('</head>',()=>'<style>'+read('public/paper.css')+'\n'+read('public/field.css')+'\n'+read('public/watch.css')+'</style></head>'))
for(const name of ['door','quay','broadcast'])copyFileSync('play/'+name+'.mp3',root+'/'+name+'.mp3')
// Cache full responses on demand. Browsers may also stream byte ranges.
const clips=readdirSync('play/voices').filter(name=>name.endsWith('.mp3')).sort()
const cues=JSON.parse(read('play/cues.json'))
const voices=[...Object.values(cues),'m1_narrator_brief',...JSON.parse(read('murder-case.json')).records.filter(r=>r.kind==='testimony').map(r=>'m1_testimony_'+r.id)]
if(voices.length!==40||new Set(voices).size!==40||voices.some(id=>!clips.includes(id+'.mp3')))throw Error('Incomplete voice pack')
mkdirSync(root+'/voices',{recursive:true})
for(const id of voices)copyFileSync('play/voices/'+id+'.mp3',root+'/voices/'+id+'.mp3')
writeFileSync(root+'/voice-index.js','export const cues='+JSON.stringify(cues)+',files='+JSON.stringify(voices))
writeFileSync(root+'/credits.txt','After Hours · Voices by elevenlabs.io · Personal noncommercial use only.\n'+read('play/LUCIDE-LICENSE.txt')+'\n'+read('play/THREE-LICENSE.txt'))
const sfx=readdirSync('play/sfx').filter(f=>f.endsWith('.mp3')).map(f=>'sfx/'+f)
mkdirSync(root+'/sfx',{recursive:true})
for(const name of sfx)copyFileSync('play/'+name,root+'/'+name)
const files=readdirSync(root).filter(f=>f!=='sw.js'&&f!=='sfx'&&f!=='voices'&&f!=='night.html'&&f!=='releases').concat(sfx).sort(),version=createHash('sha256').update(files.map(f=>f+':'+createHash('sha256').update(readFileSync(root+'/'+f)).digest('hex')).join('\n')).digest('hex').slice(0,20)
// A previous cache-first worker knows only the unversioned module URLs.
const prefix='/releases/'+version+'/'
mkdirSync(root+prefix,{recursive:true})
const scripts=files.filter(f=>/\.m?js$/.test(f))
for(const name of scripts)copyFileSync(root+'/'+name,root+prefix+name)
const shell=read(root+'/index.html').replace('"/client.js"','"'+prefix+'client.js"').replace('"/three.module.js"','"'+prefix+'three.module.js"')
writeFileSync(root+'/index.html',shell)
writeFileSync(root+'/night.html',shell)
const urls=['/','/night',...scripts.map(f=>prefix+f)]
const extras=['/updates',...files.filter(f=>f.endsWith('.mp3')||f.endsWith('.txt')).map(f=>'/'+f)]
writeFileSync(root+'/sw.js',`const CACHE='after-hours-local-${version}',FILES=${JSON.stringify(urls)};
const EXTRAS=${JSON.stringify(extras)}
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(CACHE)
 await cache.addAll(FILES.map(path=>new Request(path,{cache:'reload'})))
 await self.skipWaiting()
})()))
self.addEventListener('activate',e=>e.waitUntil(caches.open(CACHE).then(c=>Promise.allSettled(EXTRAS.map(path=>c.add(path))))))
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('after-hours-local-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
const VOICES=new Set(${JSON.stringify(voices.map(id=>'/voices/'+id+'.mp3'))});
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url)
 if(u.origin!==location.origin||e.request.method!=='GET'||!VOICES.has(u.pathname)||e.request.headers.has('range'))return
 e.respondWith(caches.open(CACHE).then(async c=>{
  const hit=await c.match(u.pathname)
  if(hit)return hit
  const r=await fetch(e.request)
  if(r.status===200)await c.put(u.pathname,r.clone()).catch(()=>{})
  return r
 }))
})
self.addEventListener('fetch',e=>{
 const req=e.request,u=new URL(req.url)
 if(req.method!=='GET'||u.origin!==location.origin||req.headers.has('range'))return
 if(req.mode==='navigate'&&(u.pathname==='/'||u.pathname==='/night')){
  e.respondWith((async()=>{
   try{
    const res=await fetch(req,{cache:'no-store'})
    if(res.ok)return res
   }catch{}
   return (await caches.match(u.pathname,{cacheName:CACHE}))||Response.error()
  })())
 }else if(FILES.includes(u.pathname)||EXTRAS.includes(u.pathname)){
  e.respondWith(caches.open(CACHE).then(async c=>(await c.match(u.pathname))||fetch(req)))
 }
})
`)
console.log('After Hours built',files.length+1,'assets',version)

// Run isolated PostgreSQL-compatible regression tests on Vercel previews only.
if(process.env.VERCEL_ENV==='preview'){
 const {execFileSync}=await import('node:child_process')
 for(const name of ['check-driving','check-street','check-breakwater','check-career','check-atmosphere','check-watch','check-desk','check-duo','check-field','check-game-postgres','check-game-murder']){
  execFileSync(process.execPath,['tests/'+name+'.mjs'],{stdio:'inherit'})
 }
}
