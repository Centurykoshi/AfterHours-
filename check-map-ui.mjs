import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import {venues} from './play/venues.ts'
import {stripTypeScriptTypes} from 'node:module'
// Read the actual client source and execute the isolated map/navigation
// helper block in a recording Canvas. This is deterministic logic/geometry
// QA, not a real browser screenshot or GPU test.
const source=stripTypeScriptTypes(fs.readFileSync('play/client.ts','utf8'))
const start=source.indexOf('const MAP_HALF_X'),end=source.indexOf('function map(){',start)
assert(start>=0&&end>start)
const calls=[]
const makeCanvas=()=>({width:0,height:0,getContext:()=>new Proxy({},{
 get:(_,key)=>(...args)=>calls.push([String(key),...args]),set:()=>true
})})
const storage={}
const context={venues,sessionStorage:new Proxy(storage,{get:(o,k)=>k==='removeItem'?key=>delete o[key]:o[k]}),
 room:{code:'QA',seat:0},document:{hidden:false,createElement:tag=>{assert.equal(tag,'canvas');return makeCanvas()}},
 panel:{open:true},mode:'journal',Math,Number,Array,JSON}
vm.createContext(context)
vm.runInContext(source.slice(start,end)+';globalThis.h={townPosition,navState,navigationPins,readWaypoint,setWaypoint,mapBackground,drawMap};',context)
const h=context.h,d={houses:[[-9,-3.9],[0,-7.45],[9,-3.9]],home:[0,18],names:['Villa','Clock','Rose'],rides:[null,{label:'Car',x:-5,z:5.7},{label:'Bike',x:5,z:5.8}],area:0,p:{x:1,z:-1},facing:0,partner:[venues[1].id,3,-1,0],streets:[],lots:[],parks:[]}
for(let i=-6;i<=6;i++)for(let j=-5;j<=5;j++)d.streets.push({x:i*32,z:j*24})
d.lots.push({x:-9,z:-6,tower:false});d.parks.push({x:32,z:18})
const n=h.navState(d)
assert.equal(n.player.x,-9);assert(Math.abs(n.player.z-0.25)<1e-9);assert(n.player.inside)
assert.equal(n.partner.x,venues[1].x);assert.equal(n.partner.z,venues[1].z+4.15);assert(n.partner.inside)
assert.equal(h.townPosition(d,-1,180,-116).x,180)
assert.equal(h.townPosition(d,3,999,999).z,22.15)
assert.equal(h.townPosition(d,37,1,1),null)
assert.equal(h.navState({...d,partner:[37,1,2,3]}).partner,null)
assert.equal(h.navState({...d,partner:[-1,Infinity,0,0]}).partner,null)
const a={spots:[{id:0,found:false},{id:1,found:true},{id:4,found:true}],interviews:[{active:true,challenged:false,id:'test',host:'Archivist',title:'The ledger',venue:venues[1].id,heard:false},{active:true,challenged:true,id:'done',venue:venues[0].id}]}
const pins=h.navigationPins(d,a)
assert.equal(pins.filter(p=>p.kind==='lead').length,1)
assert.equal(pins.filter(p=>p.kind==='witness').length,1)
assert.equal(pins.find(p=>p.kind==='witness').x,venues[1].x)
assert.equal(pins.filter(p=>p.kind==='venue').length,10)
assert.equal(pins.filter(p=>p.kind==='vehicle').length,2)
assert.equal(pins.find(p=>p.id==='case-0').detail,'1 evidence locations left')
h.setWaypoint({x:-300,z:150,label:'bound'})
assert.equal(h.readWaypoint().x,-208);assert.equal(h.readWaypoint().z,132)
context.room={code:'QA',seat:1};assert.equal(h.readWaypoint(),null)
h.setWaypoint({x:42,z:16,label:'other seat'})
context.room={code:'QA',seat:0};assert.equal(h.readWaypoint().label,'bound')
h.setWaypoint(null);assert.equal(h.readWaypoint(),null)
storage['waypoint:invalid:0']=JSON.stringify({x:300,z:0,label:'bad'})
context.room={code:'invalid',seat:0};assert.equal(h.readWaypoint(),null)
const bg=h.mapBackground(d);assert.equal(bg.width,1248);assert.equal(bg.height,792)
const fill=calls.filter(v=>v[0]==='fillRect')
assert.equal(fill.length,1+143*4+1+3)
assert(calls.some(c=>c[0]==='ellipse'&&c[1]===32&&c[2]===18&&c[3]===9.7&&c[4]===4.75))
assert(calls.some(c=>c[0]==='fillRect'&&c[1]===-208&&c[2]===-120.2&&c[3]===32&&c[4]===6.4))
const canvas=makeCanvas();canvas.width=1248;canvas.height=792;h.drawMap(canvas,d,pins,pins[0])
assert(calls.some(c=>c[0]==='fillText'&&c[1]==='N'))
assert(calls.some(c=>c[0]==='translate'&&c[1]===n.player.x&&c[2]===n.player.z))
console.log('Map exact street geometry, correct indoor/outdoor player + partner, witness/lead/vehicle pins, waypoint scopes and bounded coordinates passed.')
