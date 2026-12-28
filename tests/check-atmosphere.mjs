// Run after build-local. Use the game's Three.js matrices with a headless atlas.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from '../dist/public/three.module.js'
const three=new URL('../dist/public/three.module.js',import.meta.url)
const source=readFileSync(new URL('../dist/public/atmosphere.js',import.meta.url),'utf8').replace("from 'three'","from '"+three.href+"'")
const {atmosphere}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))
const preference={matches:false}
let calls=0
const ctx=new Proxy({
 getImageData:()=>({data:new Uint8ClampedArray(512)}),
 createLinearGradient:()=>({addColorStop(){}}),
 createRadialGradient:()=>({addColorStop(){}}),
 drawImage(){calls++}
},{get:(o,k)=>o[k]??(()=>{})})
globalThis.document={createElement:()=>({getContext:()=>ctx})}
globalThis.matchMedia=()=>preference
const scene=new T.Scene(),canvas={dataset:{gpu:'1'}},air=atmosphere(scene,canvas)
const batch=scene.getObjectByName('Street atmosphere'),geo=batch.geometry
const street=[{x:0,z:0}],chunks=new Map([[0,true]])
const p=new T.Vector3(),views=[new T.OrthographicCamera(-14,14,10,-10,.1,120),new T.PerspectiveCamera(65,1.4,.1,110)]
for(const view of views){
 view.position.set(0,7,12);view.lookAt(0,0,0);view.updateMatrixWorld()
 const tick=(weather=0,out=true,compact=false,night=false)=>air.update(view,p,.05,out,night,night?21:9,weather,0,0,0,compact,chunks,street,[{x:0,z:0}],[[1,2]],[[0,4,0]])
 canvas.dataset.gpu='1'
 for(let i=0;i<80;i++){
  tick(i%3,true,i%2===0,i%4===0)
  const n=geo.drawRange.count
  assert.ok(batch.visible&&n>0&&n%6===0&&n<=(i%2?512:190)*6)
  assert.equal(scene.children.length,1)
  assert.equal(geo,batch.geometry)
  for(const attr of Object.values(geo.attributes))assert.ok(attr.array.every(Number.isFinite))
 }
 tick(0,false);assert.equal(batch.visible,false);assert.equal(air.sky,null)
 preference.matches=true;tick(1);assert.equal(batch.visible,false)
 preference.matches=false;delete canvas.dataset.gpu;tick()
 const z=new Float32Array(140*100)
 calls=0;air.paint(ctx,view,z.fill(Infinity),140,100);assert.equal(calls,0)
 air.paint(ctx,view,z.fill(-Infinity),140,100);assert.ok(calls>0)
}
console.log('Atmosphere passed both projections, weather, capacity, reuse, interiors, motion preference and depth rejection')
