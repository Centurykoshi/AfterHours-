// Shared by the offline career and the Neon action service. Prices and payouts
// are derived here. No action accepts a balance or a replacement profile.
export const fish=[
 ['Copper perch',16,14],['Silver carp',23,22],['Reed pike',32,28],['Moon eel',39,35],
 ['Mirror koi',50,31],['Crown sturgeon',75,60],['Glass trout',48,25],['Gilded tench',100,38]
]
export function fight(s,r,log){
 let tension=.24,distance=0,broken=false
 const goal=7+r.id*.28
 for(let i=0;i<log.length;i++){
  const held=Number(log[i])/9
  const surge=(i+Math.floor(r.seed/11))%10<3
  const pull=force({...r,step:i})*.033+(surge?.258:-.081)
  tension=Math.max(0,tension+held*.44+pull-.285)
  if(tension>lineLimit(s)/8){broken=true;break}
  distance+=held
  if(distance>=goal)break
 }
 return {tension:tension*8/lineLimit(s),progress:distance/goal,broken,surge:(log.length+Math.floor(r.seed/11))%10<3}
}
export const shop={
 neutral:['Limestone','wall',0,0],dusk:['Rosewood','wall',55,0,'#7d4b54'],fern:['Evergreen','wall',75,0,'#326258'],
 linen:['Plain linen','cover',0,0],quilt:['Patchwork quilt','cover',60,0],empty:['Clear shelf','display',0,0],tank:['Glass aquarium','display',120,1],
 cane:['Willow rod','rod',0,0],flex:['Split bamboo','rod',85,0],pro:['Harbour carbon','rod',205,1],
 satchel:['Creel expansion','kit',65,0],sonar:['Depth finder','kit',110,0],
 sedan:['Bureau sedan','car',0,0,'#bc4531'],estate:['Juniper estate','car',190,0,'#27624f'],coupe:['Midnight coupé','car',350,2,'#263952'],
 moto:['Bureau bike','bike',0,0,'#bc4531'],tour:['Sunset tourer','bike',125,0,'#d78b26'],racer:['Salt racer','bike',235,1,'#27848a'],
 plain:['Bureau coat','coat',0,0],berry:['Mulberry coat','coat',55,0,'#89324d'],moss:['Forest coat','coat',80,0,'#396348'],ivory:['Ivory coat','coat',140,2,'#f3d9aa'],
 silk:['Original scarf','scarf',0,0],blue:['Indigo scarf','scarf',35,0,'#394684'],ochre:['Gold scarf','scarf',45,0,'#f1ac32'],
 bare:['No glasses','eyes',0,0],shades:['Smoked lenses','eyes',70,1],round:['Brass spectacles','eyes',48,0],
 brass:['Standard trim','trim',0,0],pearl:['Pearl paint','trim',90,0,'#e2d5bc'],ink:['Ink paint','trim',105,1,'#282336']
}
export const customers=[['Night Owl Diner',-64,46.26],['North Observatory',0,-121.74],['South Arcade',160,94.26]]
export const fresh=()=>({coins:60,owned:Object.keys(shop).filter(k=>!shop[k][2]),gear:{wall:'neutral',cover:'linen',display:'empty',car:'sedan',bike:'moto',coat:'plain',scarf:'silk',eyes:'bare',rod:'cane',trim:'brass'},bag:[],records:{},solved:[],releases:0,catches:0,attempts:0,bait:2,order:0,streak:0,round:null,charms:0,deliveries:0,parcel:null,prizes:[],message:'Your first rod and two lures are on the house.'})
export const capacity=s=>s.owned.includes('satchel')?16:8
export const demand=s=>(s.order*3+1)%5
export const value=(s,f)=>Math.ceil((fish[f.id][1]+Math.floor(f.cm/4))*.46)+(f.id===demand(s)?10:0)
export const medals=[
 ['First haul',s=>s.catches>=1,10],['River keeper',s=>s.releases>=3,40],['Naturalist',s=>Object.keys(s.records).length>=5,90],
 ['Cold water',s=>s.streak>=3,12],['Major crimes',s=>s.solved.length>=3,150],['Harbour fleet',s=>s.owned.includes('estate')&&s.owned.includes('tour'),65],
 ['Master angler',s=>Object.keys(s.records).length===8,275]
]
export const shoals=[['Reeds',0,1,2,4],['Open water',1,3,4,5],['Stone bank',0,2,3,6]]
export function shoal(k){return ((k%3)+3)%3}
export const force=r=>[1,2,1,3,1,2,3,2,1][(r.step+r.seed)%9]
export const lineLimit=s=>s.gear.rod==='pro'?12:s.gear.rod==='flex'?10:8
export function next(s,op,arg){
 const reject=message=>{throw Error(message)}
 const num=(v,max)=>Number.isInteger(v)&&v>=0&&v<=max
 const say=t=>{s.message=t}
 if(op==='case'){
  if(!num(arg,14)||s.solved.includes(arg))reject('Already rewarded.')
  s.solved.push(arg);s.coins+=150;say('Case closed · +150 crowns')
 }else if(op==='buy'||op==='equip'){
  if(typeof arg!=='string'||!Object.hasOwn(shop,arg))reject('Unknown item.')
  const [name,slot,cost,rank]=shop[arg]
  if(op==='buy'){
   if(s.owned.includes(arg)||s.coins<cost||s.solved.length<rank)reject('Check funds and case rank.')
   s.coins-=cost;s.owned.push(arg)
  }
  if(!cost&&!s.owned.includes(arg))s.owned.push(arg)
  if(!s.owned.includes(arg))reject('Purchase this first.')
  if(slot!=='kit')s.gear[slot]=arg
  say(name+(slot==='kit'?' unlocked.':' equipped.'))
 }else if(op==='bait'){
  if(s.coins<12||s.bait>96)reject('Cannot buy lures.')
  s.coins-=12;s.bait+=3;say('Three bright lures packed.')
 }else if(op==='cast'||op==='angle'){
  if(s.round||!num(arg,5)||s.bag.length+Number(!!s.parcel)>=capacity(s))reject('Finish the current cast or empty your creel.')
  const lure=arg>2
  if(lure&&!s.bait)reject('No lures left.')
  if(lure)s.bait--
  const n=++s.attempts,seed=Math.floor((Math.sin(n*83.42+arg)*.5+.5)*99991)
  const id=lure&&n%4===0?7:shoals[arg%3][1+(lure?2+seed%2:seed%4)]
  s.round={live:op==='angle',id,seed,zone:arg%3,cm:fish[id][2]+seed%27,step:0,left:7+Math.floor(id/2),tension:1}
  say('A bite! Watch the pull before you reel.')
 }else if(['reel','pump','ease','cut','land'].includes(op)){
  const r=s.round
  if(!r)reject('Cast first.')
  if(op!=='cut'&&!!r.live!==(op==='land'))reject('Wrong fishing mode.')
  if(op==='land'){
   if(typeof arg!=='string'||!/^\d{20}$/.test(arg))reject('Incomplete cast.')
   const result=fight(s,r,arg)
   if(result.broken)r.tension=99
   else if(result.progress<1)r.step=13
   else r.left=0
  }
  const pull=force(r)
  r.step++
  if(op==='ease')r.tension=Math.max(0,r.tension-5)
  else if(op!=='land'){r.tension+=pull+(op==='pump'?2:0);r.left-=op==='pump'?4:2}
  if(op==='cut'||r.tension>lineLimit(s)||r.step>12){
   s.round=null;s.streak=0;say(op==='cut'?'Line released.':r.step>12?'The fish escaped.':'The line snapped. Ease off sooner.')
  }else if(r.left<=0){
   s.round=null;s.catches++;s.streak++
   const best=r.cm>(s.records[r.id]||0)
   if(best)s.records[r.id]=r.cm
   s.bag.push({id:r.id,cm:r.cm,tag:s.attempts})
   const bonus=s.catches%5===0
   if(bonus){s.charms++;s.coins+=12}
   say(fish[r.id][0]+' · '+r.cm+' cm'+(best?' · Personal best!':'')+(bonus?' · Found a brass charm worth 12 crowns!':''))
  }else say(op==='ease'?'The rod straightens.':'The fish comes closer.')
 }else if(op==='pack'){
  if(s.parcel||!s.bag.length)reject('Pack one catch at a time.')
  const item=s.bag.shift()
  s.parcel={item,to:s.deliveries%customers.length,fee:value(s,item)+50}
  say('Cold box packed. Drive or walk to '+customers[s.parcel.to][0]+'. Fast travel returns the catch.')
 }else if(op==='return'||op==='deliver'){
  if(!s.parcel)reject('No delivery in progress.')
  if(op==='deliver'){
   s.coins+=s.parcel.fee;s.deliveries++;say('Delivery signed · +'+s.parcel.fee+' crowns')
  }else{s.bag.unshift(s.parcel.item);say('Order cancelled. Your fish is back in the creel.')}
  s.parcel=null
 }else if(op==='sell'||op==='release'||op==='all'){
  const chosen=s.bag.filter(f=>op==='all'||f.tag===arg)
  if(!chosen.length)reject('Nothing to trade.')
  s.bag=s.bag.filter(f=>!chosen.includes(f))
  if(op==='release'){s.releases++;s.bait++;say('Released safely · +1 lure')}
  else{
   const paid=chosen.reduce((a,f)=>a+value(s,f),0)
   if(chosen.some(f=>f.id===demand(s)))s.order++
   s.coins+=paid;say('Sold '+chosen.length+' · +'+paid+' crowns')
  }
 }else reject('Unknown action.')
 for(const [name,test,bonus] of medals)if(!s.prizes.includes(name)&&test(s)){
  s.prizes.push(name);s.coins+=bonus;s.message+=' · '+name+' +'+bonus
 }
 return s
}
