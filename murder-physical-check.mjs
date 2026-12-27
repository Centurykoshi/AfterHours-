import assert from 'node:assert/strict'
import {stripTypeScriptTypes} from 'node:module'
import {readFileSync} from 'node:fs'
import * as T from './play/three.module.js'
const url=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64'),threeURL=new URL('./play/three.module.js',import.meta.url).href
const load=async(path)=>import(url(stripTypeScriptTypes(readFileSync(path,'utf8')).replace("from 'three'",`from ${JSON.stringify(threeURL)}`)))
const m=await load('play/murder-scene.ts'),{venues}=await load('play/venues.ts')
const casePath=process.env.AFTER_HOURS_MURDER_CASE||'murder-case.json',story=JSON.parse(readFileSync(casePath,'utf8')),resources=story.records.map(({id,seat,location,kind,title,marker,person})=>({id,seat,location,kind,title,...(Number.isInteger(marker)?{marker}:{}),...(person?{person}:{})})),publicStory={locations:story.locations,resources}
assert.equal(story.id,9);assert.equal(m.MURDER_CASE_ID,9)
const source=readFileSync('play/world.ts','utf8'),moduleSource=readFileSync('play/murder-scene.ts','utf8'),helpers=source.slice(source.indexOf('let seed=1021'),source.indexOf('type Rect=')),windowFrame=source.slice(source.indexOf('function windowFrame('),source.indexOf('\nfunction cottage(')),citizen=source.slice(source.indexOf('function citizen('),source.indexOf('\nfunction garden(')),freeSource=source.slice(source.indexOf('function free(x,z){'),source.indexOf('\nfunction go('))
assert(!moduleSource.includes('LQ-17')&&!moduleSource.includes('22:07')&&!moduleSource.includes('Nera Vale')&&!moduleSource.includes('detailAnswer'));for(const e of story.records)assert(!moduleSource.includes(e.text),'no unrevealed authored text in geometry')
function kitFor(area){return new Function('T','profile','area',`const pi=Math.PI,actors=new T.Group(),stage=new T.Group(),night=false,coatColors=['#b44938','#df9e35','#46708c','#995586','#407c63','#ae5d44'];let maker=stage,solids=[],limits=[6.42,4.35,-4.32],state={id:9};const block=(x,z,w,d)=>solids.push([x,z,w/2+.34,d/2+.34]);${helpers};${windowFrame};${citizen};${freeSource};return {stage,solids,limits,free,kit:{box,cyl,ball,beam,local,block,windowFrame,citizen}}`)(T,x=>x,area)}
function reachable(free,anchor){const start=[0,3],target=anchor,seen=new Set([0+'|'+3]),q=[start];for(let i=0;i<q.length&&i<12000;i++){const [x,z]=q[i];if(Math.hypot(target.x-x,target.z-z)<.36&&m.murderCanUseAnchor(0,0,{x,z},target,free))return true;for(const [dx,dz] of [[.25,0],[-.25,0],[0,.25],[0,-.25]]){const a=x+dx,b=z+dz,key=a+'|'+b;if(!seen.has(key)&&free(a,b)){seen.add(key);q.push([a,b])}}}return false}
function boxes(scene){scene.stage.updateMatrixWorld(true);return scene}
let propCount=0,witnessCount=0,routeCount=0,rayCount=0;const reports=[]
for(const loc of story.locations){
 const area=loc.area;if(!m.murderHasScene(area))continue
 const scene=kitFor(area),built=m.buildMurderScene(area,scene.kit);assert(built);assert.deepEqual(built.limits,scene.limits);boxes(scene)
 const projected=m.eligibleMurderMarkers(publicStory,area,0,true),wanted=resources.filter(r=>r.location===loc.id);assert.equal(projected.length,wanted.length,loc.id)
 for(const seat of [0,1]){const eligible=m.eligibleMurderMarkers({locations:story.locations,resources:resources.filter(r=>r.seat===seat)},area,seat,false);assert.equal(eligible.length,wanted.filter(r=>r.seat===seat).length);assert(eligible.every(r=>r.resource.seat===seat))}
 const propBoxes=new Map(built.propNodes.map(n=>[n.recordId,new T.Box3().setFromObject(n.node,true)]));const personBoxes=new Map(built.personNodes.map(n=>[n.person,new T.Box3().setFromObject(n.node,true)]))
 let meshes=0,triangles=0;scene.stage.traverse(o=>{if(!o.isMesh)return;meshes++;triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;for(const n of o.geometry.attributes.position.array)assert(Number.isFinite(n))})
 for(const r of projected){const box=r.witness?personBoxes.get(r.person):propBoxes.get(r.recordId);assert(box&&!box.isEmpty(),r.recordId);assert(box.min.y>=0&&box.max.y<3.05);assert(scene.free(r.anchor.x,r.anchor.z),`blocked anchor ${loc.id} ${r.recordId}: ${JSON.stringify(r.anchor)}`);assert(reachable(scene.free,r.anchor),`unreachable ${r.recordId}`);routeCount++;if(r.witness)witnessCount++;else propCount++
  const payload={recordId:r.recordId,area,...(r.witness?{person:r.person}:{marker:r.marker})};assert.equal(payload.recordId,r.resource.id);assert.equal(payload.area,loc.area)
 }
 const allProps=projected.filter(r=>!r.witness).map(r=>({...r,box:propBoxes.get(r.recordId)}))
 for(const e of allProps){const center=e.box.getCenter(new T.Vector3()),origin=center.clone().add(new T.Vector3(9,31,40));const ray=new T.Raycaster(origin,center.clone().sub(origin).normalize());const hits=ray.intersectObject(scene.stage,true);const target=m.murderPickBox(ray.ray,allProps,hits[0]?.distance??Infinity);assert.equal(target?.recordId,e.recordId,`occluded/mis-picked ${e.recordId} closest ${hits[0]?.distance}`);rayCount++}
 const first=projected.find(r=>!r.witness);if(first){const bad={...first.resource,marker:99};assert.equal(m.eligibleMurderMarkers({locations:story.locations,resources:[bad]},area,0,true).length,0);const wrong={...first.resource,location:'wrong'};assert.equal(m.eligibleMurderMarkers({locations:story.locations,resources:[wrong]},area,0,true).length,0)}
 const child=m.murderParentChild(area);if(child!==null){assert.equal(m.murderChildParent(child),area);assert(scene.free(m.childDoorAnchor.x,m.childDoorAnchor.z));assert(reachable(scene.free,m.childDoorAnchor));routeCount++}
 assert(reachable(scene.free,{x:0,z:4.03}));routeCount++
 reports.push({area,location:loc.id,props:propBoxes.size,people:personBoxes.size,meshes,triangles})
}
for(const [child,parent] of [[0,4],[1,5],[2,6]]){assert.equal(m.murderChildParent(child),parent);const a=m.murderCityAnchor(child,venues),v=venues.find(v=>v.id===parent);assert.equal(a.x,v.x);assert(Math.abs(a.z-v.z-4.16)<1e-9)}
assert.equal(m.murderChildParent(3),null);assert.equal(m.murderParentChild(8),null)
assert(!m.murderCanUseAnchor(0,4,{x:0,z:0},{x:0,z:0},()=>true));assert(!m.murderCanUseAnchor(0,0,{x:0,z:0},{x:1,z:0},()=>true));assert(!m.murderCanUseAnchor(0,0,{x:0,z:0},{x:.6,z:0},(x)=>Math.abs(x-.3)>.08));assert(m.murderCanUseAnchor(0,0,{x:0,z:0},{x:.6,z:0},()=>true));assert(!m.murderCanUseAnchor(0,0,{x:0,z:0},{x:0,z:0},()=>true,true))
assert.equal(propCount,story.records.filter(r=>Number.isInteger(r.marker)).length);assert.equal(witnessCount,story.records.filter(r=>r.kind==='testimony').length)
console.log(JSON.stringify({propCount,witnessCount,routeCount,rayCount,actualThreeGeometry:true,actualFreePredicate:true,roleEligibility:true,childParentEntranceAnchors:true,strictApproachAndObstruction:true,noUnseenText:true,reports},null,2));console.log('PASS actual 3D props/eligible marker mappings, reachable approaches, closest direct-ray pick, exact parent/child anchors, role/location and strict distance gates; actual integrated browser/server story gate pending')
