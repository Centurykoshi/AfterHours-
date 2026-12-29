import {createReadStream} from 'node:fs'
import {createBrotliDecompress} from 'node:zlib'
import {pipeline} from 'node:stream/promises'
import tar from 'tar-fs'
await pipeline(createReadStream('node_modules/@sparticuz/chromium/bin/al2023.tar.br'),createBrotliDecompress(),tar.extract('/tmp'))
process.env.LD_LIBRARY_PATH='/tmp/al2023/lib:/tmp/lib:/tmp/al2023/lib64'
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import chromium from '@sparticuz/chromium'
import {chromium as playwright} from 'playwright-core'
const server=createServer(async(req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname
 try{
 const data=path==='/seed'?'OLD':path==='/old.js'?"self.addEventListener('fetch',e=>{const p=new URL(e.request.url).pathname;if(p==='/'||p==='/client.js'||p==='/world.js')e.respondWith(new Response('OLD'))})":await readFile('dist/public'+(path==='/'?'/index.html':path==='/night'?'/night.html':path==='/updates'?'/updates.html':path))
 res.writeHead(200,{'Content-Type':path.endsWith('js')?'text/javascript':path.endsWith('css')?'text/css':'text/html'});res.end(data)
 }catch{res.writeHead(404);res.end()}
}).listen(8034,'127.0.0.1')
import {writeFile} from 'node:fs/promises'
for(const mode of ['cpu','gpu']){
const browser=await playwright.launch({args:mode==='cpu'?[...chromium.args,'--disable-webgl']:chromium.args,executablePath:await chromium.executablePath(),headless:true})
const page=await browser.newPage({viewport:{width:720,height:450},serviceWorkers:'block'})
page.setDefaultTimeout(20000);page.on('console',x=>{if(x.type()==='error')console.log('QA error',x.text().slice(0,230))})
page.on('pageerror',e=>console.log('UIERROR',e.stack.slice(0,400)))
const click=async name=>page.getByRole('button',{name,exact:true}).first().evaluate(el=>el.click())
const id=async name=>page.locator('#'+name).evaluate(el=>el.click())
try{
 const base='http://127.0.0.1:8034'
 await page.goto(base+'/night')
 await id('solo');await click('Keep investigating')
 await page.waitForFunction(()=>document.querySelector('#clock').textContent.includes('Night'))
 console.log('QA clock',await page.locator('#clock').textContent())
 await id('light');console.log('QA version',await page.locator('#path').textContent());await id('close')
 
 await page.evaluate(async()=>{const url=new URL(document.querySelector('script[src*="client.js"]').src);const w=await import(new URL('./world.js',url));w.travel(11.6,1.3)})

 const root=await page.locator('script[src*="client.js"]').getAttribute('src')
 async function snap(label){
  const css=await page.addStyleTag({content:'body *:not(#world):not(:has(#world)){visibility:hidden!important}'})
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))))
  const data=await page.screenshot({type:'jpeg',quality:81,timeout:65000})
  await writeFile('dist/public/'+mode+label+'.txt',data.toString('base64'))
  await css.evaluate(el=>el.remove())
  console.log('QA shot',mode,label,data.length)
 }
 await snap('street')
 if(mode==='cpu'){
  await click('Menu');await id('kit');await id('torch')
  await click('Menu');await id('kit');await id('album');await id('photo-new')
  await page.waitForSelector('#prints img')
  console.log('QA photo',await page.locator('#prints figcaption').textContent())
  await id('close');await click('Menu');await id('kit');await id('coffee')
  await page.keyboard.down('w')
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))))
  await page.keyboard.up('w')
  console.log('QA test ride',await page.evaluate(async root=>(await import(root.replace('client.js','world.js'))).testRide('sedan'),root))
  await page.keyboard.press('z');await snap('car');await id('act')
  console.log('QA bike',await page.evaluate(async root=>(await import(root.replace('client.js','world.js'))).testRide('moto'),root))
  await snap('bike');await id('act')
  await page.evaluate(async root=>{
   const w=await import(root.replace('client.js','world.js'))
   w.travel(64,30);w.waitUntil(6);w.posture('lean')
   const s=await import(root.replace('client.js','studio.js'))
   const wrap=document.createElement('div');document.body.append(wrap);wrap.id='probe';wrap.innerHTML='<canvas width="720" height="300"></canvas><button data-flip>flip</button><button data-zoom>zoom</button><output></output>'
   s.studio(wrap,{text:'Filing check',type:'file'},'evidence',null)
   wrap.querySelector('button').click()
  },root)
  await page.waitForFunction(()=>document.querySelector('#probe output').textContent.includes('Filing'))
  console.log('QA inspection passed')
  await snap('dawn')
 }
 console.log('QA done',mode)
}catch(e){console.log('QA failure',e.message.slice(0,500))}
finally{await browser.close()}
}
server.close()