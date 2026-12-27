// Entries live beside the case in the existing versioned JSON document.
export function changeDesk(room,m,sources){
 const bad=error=>({error})
 if(room.solo)return bad('Shared desks require a duo room.')
 if(m.type==='field'){
  const limit=sources.get(m.recordId)
  if(!limit||m.step>limit||m.step<limit&&m.marks.some(n=>n!==5||limit!==2||m.step!==1))return bad('Inspect the correct surface first.')
  const book=room.field??={}
  const item=book[m.recordId]??={step:0,marks:[]}
  const marks=[...new Set([...item.marks,...m.marks])].sort()
  if(m.step<=item.step&&marks.length===item.marks.length&&(!m.photo||m.photo===item.photo))return {changed:false}
  item.step=Math.max(m.step,item.step)
  item.marks=marks
  if(m.photo)item.photo=m.photo
 }else{
  if(!m.items.every(x=>sources.has(x)))return bad('File the evidence before adding a thread.')
  const desk=(room.boards??={})[room.index]??={pins:[],links:[]}
  const pins=m.items.length===1
  const list=pins?desk.pins:desk.links
  const key=pins?m.items[0]:m.items.slice().sort().join('|')
  const at=list.indexOf(key)
  if((at>=0)===m.present)return {changed:false}
  if(m.present){
   if(list.length>=72)return bad('Remove a thread before adding another.')
   list.push(key)
  }else list.splice(at,1)
 }
 return {changed:true}
}
