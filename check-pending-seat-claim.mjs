import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {makePendingSeatClaims} from './play/pending-seat-claim.mjs'
const storage=()=>{const m=new Map;return{getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}}
const random=()=>randomBytes(32).toString('base64url')
const aStore=storage(),bStore=storage(),d=storage()
const a=makePendingSeatClaims(aStore,d,{random}),b=makePendingSeatClaims(bStore,d,{random})
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++},ok=x=>{assert.ok(x);n++}
const host=a.prepareCreate(9,0);ok(host.ok);eq(host.request.id,9);eq(host.request.createClaim.length,43)
const persisted=makePendingSeatClaims(aStore,d,{random});eq(persisted.prepareCreate(9,0).request,host.request)
const other=a.prepareCreate(0,0);ok(other.ok);ok(other.request.createClaim!==host.request.createClaim)
const bHost=b.prepareCreate(9,0);ok(bHost.ok);ok(bHost.request.createClaim!==host.request.createClaim)
const join=a.prepareJoin('abcdef');ok(join.ok);eq(join.request.code,'ABCDEF')
const bJoin=b.prepareJoin('ABCDEF');ok(bJoin.ok);ok(bJoin.request.joinClaim!==join.request.joinClaim)
eq(makePendingSeatClaims(aStore,d,{random}).prepareJoin('ABCDEF').request,join.request)
const bad={type:'room',solo:false,code:'ABCDEF',key:bJoin.request.joinClaim,seat:1,id:9,avatar:1}
eq(a.confirm(join.request,bad,()=>true).ok,false);eq(a.prepareJoin('ABCDEF').request,join.request)
const good={...bad,key:join.request.joinClaim}
eq(a.confirm(join.request,good,()=>false).ok,false);eq(a.prepareJoin('ABCDEF').request,join.request)
let saved
eq(a.confirm(join.request,good,p=>{saved=p;return true}).ok,true)
eq(saved,{code:'ABCDEF',key:join.request.joinClaim})
ok(a.prepareJoin('ABCDEF').request.joinClaim!==join.request.joinClaim)
eq(b.prepareJoin('ABCDEF').request,bJoin.request)
const acceptedHost={type:'room',solo:false,code:'QWER23',key:host.request.createClaim,seat:0,id:9,avatar:0}
eq(a.confirm(host.request,{...acceptedHost,avatar:1},()=>true).ok,false)
eq(a.prepareCreate(9,0).request,host.request)
eq(a.confirm(host.request,acceptedHost,()=>true).ok,true)
ok(a.prepareCreate(9,0).request.createClaim!==host.request.createClaim)
const denied={getItem(){throw Error('blocked')},setItem(){throw Error('blocked')}}
eq(makePendingSeatClaims(denied,d,{random}).prepareJoin('ABCDEF').ok,false)
eq(a.prepareJoin('INVALID!').ok,false)
eq(makePendingSeatClaims(storage(),d,{random:()=> 'x'.repeat(43)}).prepareCreate(0,0).ok,false)
const fresh=makePendingSeatClaims(storage(),d,{random})
eq(fresh.pendingScopes(),[])
const recovered=fresh.restoreLastPending();ok(recovered.ok)
ok(fresh.pendingScopes().length===1)
let clock=1000000;const expiredStore=storage(),expired=makePendingSeatClaims(expiredStore,d,{random,clock:()=>clock})
const oldJoin=expired.prepareJoin('ABCDEF');ok(oldJoin.ok)
clock+=15*60*1000;eq(expired.prepareJoin('ABCDEF').request,oldJoin.request)
clock+=1;eq(expired.prepareJoin('ABCDEF').expired,true);eq(expired.pendingScopes(),[{type:'join',code:'ABCDEF',expired:true}])
eq(expired.recoverJoin('ABCDEF').request,oldJoin.request);eq(expired.pendingScopes()[0].expired,false)
eq(expired.recoverJoin('QWER23').ok,false)
const late={type:'room',solo:false,code:'ABCDEF',key:oldJoin.request.joinClaim,seat:1,id:9,avatar:1}
eq(expired.confirm(oldJoin.request,late,()=>{throw Error('storage')} ).ok,false)
eq(expired.prepareJoin('ABCDEF').request,oldJoin.request)
eq(expired.abandon({type:'join',code:'ABCDEF'}),true);ok(expired.prepareJoin('ABCDEF').request.joinClaim!==oldJoin.request.joinClaim)
console.log('Isolated precommitted per-tab pending create/join credential helper PASS',n,'; no raw credential output')
