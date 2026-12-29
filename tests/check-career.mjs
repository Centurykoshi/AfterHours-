import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {PGlite} from '@electric-sql/pglite'
import {randomBytes,randomUUID} from 'node:crypto'
import {careers,validate} from '../server/career.mjs'
import {fresh,next,force,lineLimit,fish,shop,capacity} from '../play/career-rules.mjs'
const s=fresh()
const take=(op,value=null)=>next(s,op,value)
assert.throws(()=>take('buy','coupe'))
assert.throws(()=>take('equip','racer'))
assert.throws(()=>take('buy','__proto__'))
take('cast',0)
assert.throws(()=>take('cast',0))
take('cut')
for(let i=0;i<100;i++){
 take('cast',i%3+(s.bait&&i%4===2?3:0))
 const count=s.catches
 while(s.round){
  const r=s.round,room=lineLimit(s)-r.tension-force(r)
  take(room<0?'ease':room>=2&&r.left>2?'pump':'reel')
 }
 assert.equal(s.catches,count+1)
 if(i===0){take('pack');take('return');take('pack');take('deliver')}
 else if(i%3===0)take('release',s.bag[0].tag)
 else take(i%2?'sell':'all',s.bag[0].tag)
}
assert.equal(s.deliveries,1)
assert.equal(s.charms,20)
assert.equal(Object.keys(s.records).length,fish.length)
assert.equal(s.bag.length,0)
assert.throws(()=>take('buy','coupe'))
take('case',9);take('case',14)
assert.throws(()=>take('case',14))
for(const id of Object.keys(shop))if(!s.owned.includes(id))take('buy',id)
assert.equal(capacity(s),16)
assert.equal(s.gear.car,'coupe')
assert.equal(s.gear.bike,'racer')
assert.throws(()=>take('buy','tour'))
const db=new PGlite()
await db.exec(readFileSync(new URL('../server/career.sql',import.meta.url),'utf8'))
const svc=careers(db),token=randomBytes(32).toString('hex')
const request={token,rev:0,actions:[['case',1],['buy','tour']],receipt:randomUUID()}
assert.ok(validate(request).ok)
assert.ok(!validate({...request,token:'short'}).ok)
const [a,b]=await Promise.all([svc.processAction(request),svc.processAction(request)])
assert.deepEqual(a,b)
assert.equal(a.revision,2)
assert.equal(a.profile.coins,85)
const loaded=await svc.processAction({...request,actions:[],restore:true})
assert.equal(loaded.profile.gear.bike,'tour')
const bad=await svc.processAction({...request,rev:2,actions:[['case',3],['buy','fake']]})
assert.equal(bad.invalid,true)
assert.deepEqual(await svc.processAction({...request,actions:[]}),loaded)
assert.equal((await svc.processAction({...request,restore:true,actions:[],token:randomBytes(32).toString('hex')})).missing,true)
await db.close()
console.log('Career: fishing, all gear, shipments, records, SQL reload, atomic replay and profile isolation passed')
