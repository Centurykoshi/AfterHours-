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
 const data=await readFile('dist/public'+(path==='/'?'/index.html':path))
 res.writeHead(200,{'Content-Type':path.endsWith('js')?'text/javascript':path.endsWith('css')?'text/css':'text/html'});res.end(data)
 }catch{res.writeHead(404);res.end()}
}).listen(8034,'127.0.0.1')
import {writeFile} from 'node:fs/promises'
for(const mode of ['cpu','gpu']){
const browser=await playwright.launch({args:mode==='cpu'?[...chromium.args,'--disable-webgl']:chromium.args,executablePath:await chromium.executablePath(),headless:true})
const page=await browser.newPage({viewport:{width:800,height:490},serviceWorkers:'block'})
page.setDefaultTimeout(45000);page.on('console',x=>{if(x.type()==='error')console.log('QA error',x.text().slice(0,230))})
page.on('pageerror',e=>console.log('UIERROR',e.stack.slice(0,400)))
const click=async name=>page.getByRole('button',{name,exact:true}).first().evaluate(el=>el.click())
const id=async name=>page.locator('#'+name).evaluate(el=>el.click())
try{
 await page.goto('http://127.0.0.1:8034/')
 await id('solo');await click('Keep investigating')
 await id('light');await id('wait-night')
 console.log('QA backend',mode,await page.evaluate(()=>document.getElementById('world').dataset.gpu))
 await page.addStyleTag({content:'body *:not(#world):not(:has(#world)){visibility:hidden!important}'})
 async function snap(label){
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))))
  const data=await page.screenshot({type:'jpeg',quality:81,timeout:50000})
  await writeFile('dist/public/'+mode+label+'.txt',data.toString('base64'))
  console.log('QA shot',mode,label,data.length)
 }
 await snap('night')
 await page.evaluate(async()=>{const w=await import('/world.js');w.travel(11.6,1.3)})
 await snap('street')
 for(const id of ['sedan','moto']){
  console.log('QA ride',id,await page.evaluate(async id=>(await import('/world.js')).testRide(id),id))
  await snap(id)
  await page.locator('#act').evaluate(el=>el.click())
 }
 console.log('QA done',mode)
}catch(e){console.log('QA failure',e.message.slice(0,500))}
finally{await browser.close()}
}
server.close()
