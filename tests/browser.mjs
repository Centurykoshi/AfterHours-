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
const browser=await playwright.launch({args:[...chromium.args,'--disable-webgl'],executablePath:await chromium.executablePath(),headless:true})
const page=await browser.newPage({viewport:{width:1280,height:800},serviceWorkers:'block'})
page.setDefaultTimeout(24000)
page.on('pageerror',e=>console.log('UIERROR',e.stack.slice(0,400)))
const click=async name=>page.getByRole('button',{name,exact:true}).first().evaluate(el=>el.click())
const id=async name=>page.locator('#'+name).evaluate(el=>el.click())
try{
 await page.goto('http://127.0.0.1:8034/')
 await id('solo');await click('Keep investigating');await id('minimap-open')
 console.log('QA map',await page.locator('#map-choice').innerText())
 await id('map-career');await click('Garage');await click('Preview');await click('Tailor')
 await click('Preview');await click('Home');await click('Buy · 55 cr')
 console.log('QA home',await page.locator('.cq-note').innerText())
 await click('Quay');await click('Travel to pier');await click('Live cast')
 await page.getByRole('button',{name:/Hold to reel/}).evaluate(el=>el.dispatchEvent(new KeyboardEvent('keydown',{code:'Space'})))
 await page.waitForSelector('text=Live cast',{timeout:32000})
 console.log('QA line',await page.locator('.cq-note').innerText())
 await click('Investigate the pond blackout')
 console.log('QA file', (await page.locator('#nw-body').innerText()).slice(0,185))
 async function trip(dest){await click('Travel · '+dest);await id('watch-track')}
 await trip('Lotus Pond');await click('Lift the print');await trip('Market');await click('Recover the till log')
 const notch=await page.locator('#nw-body svg[aria-label^="Ridge"]').first().getAttribute('aria-label')
 await click('Card '+(['left','top','right'].indexOf(notch.split(' ').at(-1))+1))
 await trip('Wave FM');await click('Offer protection');await click('Present till log · 21:10')
 for(const name of ['Postmaster signs','Power failure','Van leaves','Siren'])await page.getByRole('button',{name:new RegExp('^'+name)}).first().evaluate(el=>el.click())
 await trip('Clock Museum');await click('Set clock');await trip('Post Office');await click('Open tube');await click('Seal · 35 coins / +2 rep')
 console.log('QA story', (await page.locator('#nw-body').innerText()).slice(0,150))
 await id('close');await id('journal');await page.getByText('Connections',{exact:true}).first().evaluate(el=>el.click());await click('Open evidence desk')
 console.log('QA board',await page.locator('#pb-back').innerText())
 await id('close');await click('Menu');await id('menu-career');await click('Garage');await click('Test ride')
 await page.waitForFunction(()=>document.body.innerText.includes('Park to return'));console.log('QA drive',(await page.locator('body').innerText()).slice(-380))
 console.log('QA done')
}catch(e){console.log('QA failure',e.message.slice(0,650),(await page.locator('body').innerText()).slice(-350))}
finally{await browser.close();server.close()}
