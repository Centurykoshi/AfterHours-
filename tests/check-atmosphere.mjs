// Run after build-local. Use the game's Three.js matrices with a headless atlas.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from '../dist/public/three.module.js'
const three=new URL('../dist/public/three.module.js',import.meta.url)
const source=readFileSync(new URL('../dist/public/atmosphere.js',import.meta.url),'utf8').replace("from 'three'","from '"+three.href+"'")
const {atmosphere}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))
const ctx={
 getImageData:()=>({data:new Uint8ClampedArray(512)}),
 createLinearGradient:()=>({addColorStop(){}}),
 fillRect(){}
}
globalThis.document={createElement:()=>({getContext:()=>ctx})}
const scene=new T.Scene(),original=scene.background,air=atmosphere(scene)
for(const weather of [0,1,2])for(const hour of [6,12,21]){
 air.update(true,hour===21,hour,weather)
 assert.equal(scene.children.length,0)
 assert.ok(scene.background.isTexture)
 assert.equal(air.sky.length,128)
 assert.equal(air.paint,undefined)
}
air.update(false,false,12,0)
assert.equal(scene.background,original)
assert.equal(air.sky,null)
