import {newStories} from './case-library.mjs'
import {reasoningLegacyHints} from './reasoning-hints.mjs';
// Exact authored sources copied from sealed murder engine / legacy worker.
import books from './cases.json' with {type:'json'};
import interviews from './interviews.json' with {type:'json'};
import murderCase from './murder-case.json' with {type:'json'};
const catalog=[...books,murderCase,...newStories]
// Server-only original case. Existing puzzle books and room/D1 schema remain unchanged.
// Only explicit acquired records and justified inference text are projected to clients.
const MURDER_MODE='murder-v1'
const murderInitial=()=>({examined:{},records:{},shared:[],inferences:{},votes:[null,null],review:null})
const murderRecord=id=>typeof id==='string'&&murderCase.records.find(x=>x.id===id)
const murderRelation=id=>typeof id==='string'&&murderCase.conclusions.find(x=>x.id===id)
const murderHas=(o,k)=>Object.hasOwn(o,k)
const murderOwn=(r,i,e)=>r.solo||e.seat===i
const murderSeen=(r,i,e)=>murderOwn(r,i,e)||r.storyState.shared.includes(e.id)
const murderCommon=(r,e)=>murderHas(r.storyState.records,e.id)&&(r.solo||r.storyState.shared.includes(e.id))
const murderSameSet=(a,b)=>a.length===b.length&&a.every(x=>b.includes(x))
const murderList=(a,max=16)=>Array.isArray(a)&&a.length<=max&&a.every(x=>typeof x==='string'&&x.length<=64)&&new Set(a).size===a.length
const murderPublicRecord=e=>({id:e.id,seat:e.seat,location:e.location,kind:e.kind,title:e.title,...(Number.isInteger(e.marker)?{marker:e.marker}:{}),...(e.person?{person:e.person}:{})})
const murderPublicContent=e=>({...murderPublicRecord(e),text:e.text,...(e.visual?{visual:e.visual}:{})})
function murderView(r,i,version){
 const c=murderCase,s=r.storyState, records=c.records.filter(e=>murderSeen(r,i,e)&&murderHas(s.records,e.id));
 const resources=c.records.filter(e=>murderSeen(r,i,e)).map(e=>({...murderPublicRecord(e),examined:murderHas(s.examined,e.id),collected:murderHas(s.records,e.id),shared:s.shared.includes(e.id)}));
 const fields=c.accusation.fields.map(f=>f.id==='suspect'?{id:f.id,label:f.label,options:c.suspects.map(x=>({id:x.id,label:x.name}))}:{id:f.id,label:f.label,options:f.options});
 const story={version:c.version,title:c.title,brief:c.brief,victim:c.victim,suspects:c.suspects,locations:c.locations,resources,
  records:records.map(e=>({...murderPublicContent(e),foundAt:s.records[e.id].at,foundBy:s.records[e.id].by,shared:s.shared.includes(e.id)})),
  inspections:c.records.filter(e=>murderOwn(r,i,e)&&murderHas(s.examined,e.id)&&!murderHas(s.records,e.id)).map(e=>({...murderPublicContent(e),...(e.detailOptions?{detailOptions:e.detailOptions}:{})})),
  conclusions:c.conclusions.map(f=>({id:f.id,label:f.label,formed:murderHas(s.inferences,f.id),...(f.tool?{tool:f.tool}:{}),...(f.requires?{requires:f.requires}:{}),...(murderHas(s.inferences,f.id)?{recordIds:s.inferences[f.id].recordIds,text:f.text,formedAt:s.inferences[f.id].at,...(s.inferences[f.id].marks?{marks:s.inferences[f.id].marks}:{})}:{})})),
  accusation:{fields,requiredProof:c.accusation.requiredProof},votes:s.votes.map(Boolean),...(s.votes[i]?{ownVote:s.votes[i]}:{}),closed:r.solved, ...(s.review?{review:s.review}:{}),
  ...(r.solved?{resolution:c.solution.resolution,debrief:['studio-alibi','artist-alibi','projection-alibi'].every(k=>murderHas(s.inferences,k))?c.solution.completeDebrief:c.solution.partialDebrief}:{})};
 // Ordinary house spot compatibility only. New venue and witness affordances
 // are mapped via story.resources. Never project unacquired private text.
 const spots=resources.flatMap(e=>{const loc=c.locations.find(l=>l.id===e.location);if(!loc||loc.area>2||!Number.isInteger(e.marker))return [];const found=records.find(x=>x.id===e.id);return [{id:loc.area*4+e.marker,seat:e.seat,recordId:e.id,found:e.collected,lines:found?[found.text]:[],...(found?{foundAt:s.records[e.id].at,foundBy:s.records[e.id].by}:{})}]});
 const page={name:'Investigation',scene:c.brief,rules:[],fun:'',fields:[],choices:[],spots,hints:[],interviews:[],corroborated:[]};
 return {type:'room',version,points:r.points||0,born:r.born,partner:r.pos?.[1-i]??null,avatar:(i+(r.avatar||0))%2,otherLeft:0,solo:r.solo,id:c.id,title:c.title,cast:c.suspects.map(x=>x.name),role:r.solo?'Both investigation roles':c.roles[i],seat:i,code:r.code,online:r.keys.length===2,ready:r.ready,notes:r.notes,pages:[page],story};
}
function applyMurderAction(r,i,m){
 const s=r.storyState,changed={changed:true},unchanged={changed:false},bad=error=>({error}),award=n=>{r.points=(r.points||0)+n};
 if(r.solved)return unchanged;
 if(m.type==='murder-examine'||m.type==='murder-record'||m.type==='murder-share'){
  const e=murderRecord(m.recordId);if(!e||!murderOwn(r,i,e))return bad('This source is not available to your investigation role.');
  if(m.type==='murder-examine'){
   // Match the real authored scene and physical marker/person. The local world
   // controller separately checks actual approach distance and accessible path;
   // current legacy position messages are not authoritative anti-cheat telemetry.
   const loc=murderCase.locations.find(x=>x.id===e.location);
   if(!loc||m.area!==loc.area||(Number.isInteger(e.marker)?m.marker!==e.marker||m.person!==undefined:m.person!==e.person||m.marker!==undefined))return bad('Approach the matching source in its recorded location.');
   if(murderHas(s.examined,e.id))return unchanged;
   s.examined[e.id]={at:Date.now(),by:i};return changed;
  }
  if(m.type==='murder-record'){
   if(!murderHas(s.examined,e.id))return bad('Examine this source before recording an observation.');
   if(m.detail!==(e.detailAnswer??'record'))return bad('That observation does not match the examined source. Check it again.');
   if(murderHas(s.records,e.id))return unchanged;
   s.records[e.id]={at:Date.now(),by:i};
   if(!r.solo)s.shared.push(e.id);
   award(5);return changed;
  }
  if(!murderHas(s.records,e.id))return bad('Record this observation before sharing it.');
  if(r.solo||s.shared.includes(e.id))return unchanged;
  s.shared.push(e.id);return changed;
 }
 if(m.type==='murder-connect'||m.type==='murder-reconstruct'){
  const f=murderRelation(m.type==='murder-reconstruct'?'access-window':m.conclusionId);
  if(!f||!murderList(m.recordIds,8))return bad('Select the acquired records that support this conclusion.');
  if((m.type==='murder-reconstruct')!==(f.tool==='access-timeline'))return bad('Use the physical reconstruction tool for this record comparison.');
  if(f.requires?.some(id=>!murderHas(s.inferences,id)))return bad('Complete the related evidence reconstruction first.');
  if(!m.recordIds.every(id=>{const e=murderRecord(id);return e&&murderCommon(r,e);}))return bad(r.solo?'Record each source before comparing it.':'Both investigators must have the recorded sources. Share the needed records first.');
  if(!f.alternatives.some(a=>murderSameSet(a,m.recordIds)))return bad('These records do not establish that relationship. Compare their provenance and details.');
  if(f.tool==='access-timeline'){
   // Both bounds and the paired crossings are set from the authored public
   // records, not from a guessed culprit or arbitrary hidden puzzle value.
   const x=murderCase.reconstruction;
   if(['start','end','entry','exit','badge'].some(k=>m[k]!==x[k]))return bad('The aligned interval or the selected crossing pair does not match the acquired records.');
  }
  if(murderHas(s.inferences,f.id))return unchanged;
  s.inferences[f.id]={recordIds:[...m.recordIds],at:Date.now(),by:i,...(f.tool==='access-timeline'?{marks:Object.fromEntries(['start','end','entry','exit','badge'].map(k=>[k,m[k]]))}:{})};s.votes=[null,null];s.review=null;award(10);return changed;
 }
 if(m.type==='murder-vote'){
  if(!r.solo&&r.keys.length!==2)return bad('Invite your partner before submitting the shared theory, or start a solo investigation.');
  const fields=murderCase.accusation.fields;
  if(!murderCase.suspects.some(x=>x.id===m.suspect)||fields.filter(x=>x.id!=='suspect').some(f=>!f.options.some(o=>o.id===m[f.id])))return bad('Choose a suspect, motive and contradicted explanation.');
  if(!murderList(m.proofIds,murderCase.conclusions.length)||!m.proofIds.every(x=>murderHas(s.inferences,x)))return bad('Only established conclusions can support a submitted theory.');
  if(murderCase.accusation.requiredProof.some(id=>!m.proofIds.includes(id)))return bad('The theory still needs the reconstructed timeline, presence and motive.');
  const vote={suspect:m.suspect,motive:m.motive,falseAlibi:m.falseAlibi,proofIds:[...m.proofIds].sort()};
  if(s.votes[i]&&JSON.stringify(s.votes[i])===JSON.stringify(vote))return unchanged;
  s.votes[i]=vote;s.review=null;
  if(!r.solo&&!s.votes.every(Boolean))return changed;
  if(!r.solo&&['suspect','motive','falseAlibi'].some(k=>s.votes[0][k]!==s.votes[1][k])){
   s.review='The investigators reached different theories. Discuss your established evidence and revise your own submission.';return changed;
  }
  const truth=murderCase.solution;
  if(['suspect','motive','falseAlibi'].some(k=>vote[k]!==truth[k])){
   s.votes=[null,null];s.review='That theory does not account for the established evidence. Reconsider who, why, and the contradicted explanation together.';return changed;
  }
  r.solved=true;award(100);return changed;
 }
 return unchanged; // Legacy find/answer/interview cannot bypass this new case.
}

const norm=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'')
const fail=message=>({type:'error',message})
const ttl=86400000
// Keep receipts throughout the active room, rather than evicting an old ID
// and silently allowing its replay. The original 60 visible notes remain.
const NOTE_RECEIPTS_PER_SEAT=128
const noteIdPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const noteDigest=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),x=>x.toString(16).padStart(2,'0')).join('')
// The clues stay server-only and retain their original seat, ordering and
// physical object identity. The optional interview never changes a solution.
function clueSpot(j,seat,k){return ((k+j)%3)*4+(seat*2+Math.floor(k/3)+j)%4}
// Date metadata records actual accepted server actions, never the fictional
// chronology and never estimated backward for pre-upgrade room saves.
const validTime=at=>Number.isSafeInteger(at)&&at>0
function spotMeta(r,j,id){
 const m=r.foundMeta?.[j]?.[id]
 return m&&validTime(m.at)&&(m.by===0||m.by===1)?{foundAt:m.at,foundBy:m.by}:{}
}
function witnessTimes(status){
 return {...(status?.heard&&validTime(status.heardAt)?{heardAt:status.heardAt}:{}),...(status?.challenged&&validTime(status.challengedAt)?{challengedAt:status.challengedAt}:{})}
}
function spots(r,i,j){
 const result=[]
 catalog[r.id].acts[j].clues.forEach((lines,seat)=>{
 const n=Math.min(6,lines.length)
 for(let k=0;k<n;k++){
 const id=clueSpot(j,seat,k)
 const found=j<r.index||r.solved||!!r.found?.includes(id)
 result.push({id,seat,found,lines:found?lines.filter((_,a)=>a%n===k):[],...(found?spotMeta(r,j,id):{})})
 }
 })
 return result
}
function topics(r,j){return interviews[r.id]?.[j]??[]}
function topicStatus(r,j,id){return r.interviews?.[j]?.[id]??null}
function accessible(r,i,t){return r.solo||t.seat===i}
function foundEvidence(r,i,j){
 const act=catalog[r.id].acts[j],found=[]
 act.clues.forEach((lines,seat)=>{
  if(!r.solo&&seat!==i)return
  const n=Math.min(6,lines.length)
  lines.forEach((label,ix)=>{
   const spot=clueSpot(j,seat,ix%n)
   if(j<r.index||r.solved||r.found?.includes(spot))found.push({id:`${seat}:${ix}`,label,spot,seat,...spotMeta(r,j,spot)})
  })
 })
 return found
}
function interviewView(r,i,j){
 const active=j===r.index&&!r.solved,available=topics(r,j)
 const visible=available.filter(t=>accessible(r,i,t)).map(t=>{
  const status=topicStatus(r,j,t.id),heard=!!status?.heard,challenged=!!status?.challenged
  return {id:t.id,venue:t.venue,title:t.title,host:t.host,seat:t.seat,heard,challenged,active,...witnessTimes(status),
   ...(heard?{claim:t.claim,followup:t.followup}:{}),
   ...(challenged?{correction:t.correction}:{}),
   ...(heard&&!challenged&&active?{evidenceOptions:foundEvidence(r,i,j)}:{evidenceOptions:[]})}
 })
 // Only the status of a partner's successful cross-check is shared. Their
 // claim, correction and target remain private.
 const corroborated=available.filter(t=>topicStatus(r,j,t.id)?.challenged&& !accessible(r,i,t)).map(t=>{const at=topicStatus(r,j,t.id)?.challengedAt;return {id:t.id,title:t.title,venue:t.venue,seat:t.seat,...(validTime(at)?{challengedAt:at}:{})}})
 return {interviews:visible,corroborated}
}
// Pool the former quotas so existing rooms keep the same target.
function evidenceProgress(r,j){
 const counts=catalog[r.id].acts[j].clues.map(lines=>Math.min(6,lines.length))
 const quota=n=>Math.round(n*0.45)
 const evidenceTarget=r.solo?quota(counts[0]+counts[1]):quota(counts[0])+quota(counts[1])
 const evidenceCount=j===r.index?new Set(r.found||[]).size:Object.keys(r.foundMeta?.[j]||{}).length
 return {evidenceTarget,evidenceCount,leadsLeft:Math.max(0,evidenceTarget-evidenceCount)}
}
function choices(b,a,j){
 if(a.options)return a.options.map(options=>({count:1,options}))
 const extras=[
 [['Arch','Mint','Stable','Well','Cinema','Pantry','Jetty','Gate'],['Drum','Rose','Pearl','Kite','Bell','Moon'],['23:27','23:32','23:37','23:42','23:47']],
 [['Clove','Fennel','Lemon','Ginger','Almond','Chilli'],['Lift','Kitchen','Studio','Bar','Roof','Lobby','Garage','Pool'],['The','staff','entire','night','day','chief','only','editor']],
 [['Quay','Pier','Market','Station','Shrine','Museum','Fort','Mill'],['Silver','Copper','Olive','Ivory','Violet','Indigo'],['North','South','East','West']]
 ]
 return a.answers.map((xs,k)=>({count:xs.length,options:[...new Set([...xs,...(j===3&&extras[books.indexOf(b)]?extras[books.indexOf(b)][k]:xs.every(x=>b.cast.includes(x))?b.cast:[])])].sort()}))
}
function view(r,i,version){
 return {...caseView(r,i,version),originalCase:r.originalCase??r.id,caseEpoch:r.caseEpoch||0,pausedCases:Object.keys(r.savedCases||{}).map(Number)}
}
function caseView(r,i,version){
 if(r.caseMode===MURDER_MODE)return murderView(r,i,version)
 const b=catalog[r.id]
 const pages=b.acts.slice(0,r.index+1).map((a,j)=>({
   choices:choices(b,a,j),name:a.name,scene:a.scene,rules:a.rules,fun:a.fun,fields:a.fields,
   spots:spots(r,i,j),
   ...evidenceProgress(r,j),
   ...interviewView(r,i,j),
   hints:reasoningLegacyHints(a,j===r.index?r.hints:0),
   ...(j<r.index||r.solved?{answers:a.answers.map(xs=>xs.join(' · ')),proof:a.proof,reveal:a.reveal}:{})
 }))
 return {type:'room',version,points:r.points||0,born:r.born,partner:r.pos?.[1-i]??null,avatar:(i+(r.avatar||0))%2,otherLeft:0,solo:r.solo,id:r.id,title:b.title,cast:b.cast,role:r.solo?'Both case files':b.roles[i],seat:i,code:r.code,online:r.keys.length===2,ready:r.ready,notes:r.notes,pages}
}

export {books,catalog,murderCase,MURDER_MODE,murderInitial,applyMurderAction,noteIdPattern,noteDigest,ttl,NOTE_RECEIPTS_PER_SEAT,fail,norm,spots,evidenceProgress,topics,accessible,topicStatus,foundEvidence,view};
