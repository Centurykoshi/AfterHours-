// Injected only into the local-solo rules bundle, after the original case data.
// Retain the original nine-room envelope untouched. No network or new database.
// Missing/invalid state freezes this one saved case; it is never reset.
function validSoloCaseExtension(r){
 const dict=o=>o!==null&&typeof o==='object'&&!Array.isArray(o)
 const keys=(o,required,allowed=required)=>dict(o)&&required.every(k=>Object.hasOwn(o,k))&&Object.keys(o).every(k=>allowed.includes(k))
 const stamp=o=>keys(o,['at','by'])&&Number.isSafeInteger(o.at)&&o.at>0&&o.by===0
 const known=(o,ids)=>dict(o)&&Object.keys(o).length<=ids.length&&Object.keys(o).every(k=>ids.includes(k))
 const unique=(a,ids)=>Array.isArray(a)&&a.length<=ids.length&&new Set(a).size===a.length&&a.every(k=>ids.includes(k))
 if(r.foundMeta!==undefined){
  if(!dict(r.foundMeta))return false
  for(const [act,items] of Object.entries(r.foundMeta))if(!/^[0-3]$/.test(act)||Number(act)>r.index||!dict(items)||Object.entries(items).some(([k,v])=>! /^(?:[0-9]|1[01])$/.test(k)||!stamp(v)))return false
 }
 if(r.id!==murderCase.id)return !Object.hasOwn(r,'caseMode')&&!Object.hasOwn(r,'storyState')
 if(r.caseMode!=='murder-v1'||r.index!==0||r.solo!==true||r.hints!==0||r.ready.some(Boolean)||r.found||r.foundMeta||r.interviews)return false
 const s=r.storyState,c=murderCase,records=c.records.map(e=>e.id),facts=c.conclusions.map(e=>e.id)
 if(!keys(s,['examined','records','shared','inferences','votes','review'])||!known(s.examined,records)||!known(s.records,records)||!known(s.inferences,facts)||!Array.isArray(s.shared)||s.shared.length!==0||!Array.isArray(s.votes)||s.votes.length!==2||s.votes[1]!==null||!(s.review===null||typeof s.review==='string'&&s.review.length<=300))return false
 for(const [id,v] of Object.entries(s.examined))if(!stamp(v))return false
 for(const [id,v] of Object.entries(s.records))if(!Object.hasOwn(s.examined,id)||!stamp(v))return false
 for(const [id,v] of Object.entries(s.inferences)){
  const f=c.conclusions.find(x=>x.id===id),hasMarks=Object.hasOwn(v??{},'marks')
  if(!keys(v,['at','by','recordIds'],hasMarks?['at','by','recordIds','marks']:['at','by','recordIds'])||!stamp({at:v.at,by:v.by})||!unique(v.recordIds,records)||!v.recordIds.every(k=>Object.hasOwn(s.records,k))||!f.alternatives.some(alt=>alt.length===v.recordIds.length&&alt.every(k=>v.recordIds.includes(k)))||!((f.requires||[]).every(k=>Object.hasOwn(s.inferences,k))))return false
  if(f.tool==='access-timeline'){if(!keys(v.marks,['start','end','entry','exit','badge'])||Object.keys(c.reconstruction).some(k=>v.marks[k]!==c.reconstruction[k]))return false}
  else if(hasMarks)return false
 }
 const v=s.votes[0]
 if(!r.solved)return v===null
 if(s.review!==null||!keys(v,['suspect','motive','falseAlibi','proofIds'])||!unique(v.proofIds,facts)||!v.proofIds.every(k=>Object.hasOwn(s.inferences,k))||!c.accusation.requiredProof.every(k=>v.proofIds.includes(k)))return false
 return ['suspect','motive','falseAlibi'].every(k=>v[k]===c.solution[k])
}
