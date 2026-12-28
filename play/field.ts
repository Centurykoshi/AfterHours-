// The marks are contextual clues. The authoritative file and its answer stay in the case engine.
export const exhibits={
 medical_brief:['Medical desk','Examiner’s seal','LIVE 22:07','Report logged at 22:16','Compare the two clock sources.'],
 victim_draft:['Writing desk','N. VALE','14 + 18 NOV','Private meeting before address','Both dates refer to payments.'],
 access_log:['Visitor register','SECURITY','LQ-17','22:10 IN   /   22:14 OUT','A badge identifies a credential, not a face.'],
 blue_file_label:['Empty desk tray','N. VALE','ORIGINALS','Restoration reconciliation','The blue folder is absent from its outline.'],
 ledger_duplicate:['Accounts cabinet','DUPLICATE','14 + 18 NOV','L. Sen  /  release approved','Two approvals have no matching work receipt.'],
 archive_register:['Sign-out book','ARCHIVE','22:04 OUT','22:19   /   signed back in','Two separate entries leave an interval.'],
 badge_issue:['Badge cabinet','VISITORS','LQ-17','21:40   /   issued to L. Sen','The return deadline is not an exit time.'],
 account_query:['Treasurer’s desk','COMMITTEE','RECEIPT ABSENT','Reconciliation deferred','The query predates the draft.'],
 workshop_record:['Workshop bench','SESSION','22:06 – 22:17','Supervised demonstration','Check who stayed for the entire session.'],
 artist_letter:['Correspondence','CREW','WAGES DUE','Opening under dispute','A threat to withdraw is not a location.'],
 projection_log:['Projection desk','CUE SHEET','22:07 – 22:16','Countersigned by usher','Each cue has an attending initial.'],
 dispatch_record:['Dispatch cabinet','CALL LOG','22:16','Call from side office','Use this clock independently of the witnesses.'],
 office_audit:['Security cabinet','REVIEW','CORRIDOR','Visitor stamps reconciled','Check who crossed the corridor during the interval.'],
 last_call:['Broadcast desk','LIVE LINE','22:07','Office line  /  Mira','The clock was read after the call.'],
 studio_log:['Studio console','ON AIR','22:08 – 22:16','Technician present','This segment was attended throughout.'],
 lobby_frame:['Photographer’s desk','CONTACT PRINT','22:15','Office exit  /  blue folio','Compare the folio with the tray in the office.']
}
export const tools=['Hand','UV light','Magnifier','Powder','Tape','Camera','Lens']
export function profile(id){
 const entry=exhibits[id]
 if(!entry)return null
 const [name,owner,ink,micro,reverse]=entry
 const tray=id==='blue_file_label',drawer=tray||name.includes('cabinet'),sealed=['victim_draft','artist_letter','account_query'].includes(id)
 return {id,name,owner,ink,micro,reverse,tray,drawer,sealed,steps:tray?2:1,
  instructions:drawer?'Pull the brass handle.':sealed?'Break the wax seal.':'Lift the cover by its lower corner.'}
}
export const cm=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)/20
export function fieldKey(r){return 'quay.field.1.'+[r.code,r.born,r.caseEpoch||0,r.id].join('.')}
const cache=new Map()
export function fieldBook(r){
 const k=fieldKey(r)
 if(!cache.has(k)){
  if(cache.size>=6)cache.delete(cache.keys().next().value)
  let book={}
  try{const v=JSON.parse(localStorage.getItem(k));if(v&&typeof v==='object'&&!Array.isArray(v))book=v}catch{}
  cache.set(k,book)
 }
 return cache.get(k)
}
export function saveField(r){
 const book=fieldBook(r)
 try{localStorage.setItem(fieldKey(r),JSON.stringify(book));return true}catch{return false}
}

// Only authored observation indices travel over the network. No freeform
// journal text, full-size screenshots, scratchpads or answer keys are sent.
export function observations(id){
 const p=profile(id)
 return [p.reverse,'Raking light shows a second impression. '+p.reverse,'UV marking · '+p.ink,'Fine print · '+p.micro,
 'Partial loop on the clasp. No reference print establishes identity.','Pale outline width · approximately 24 cm','Document width · approximately 24 cm']
}
export function mergeDesk(room){
 const book=fieldBook(room)
 for(const [id,remote] of Object.entries(room.field||{}) as any){
  if(!Object.hasOwn(exhibits,id))continue
  const entry=book[id]??={step:0,notes:[]}
  entry.step=Math.max(entry.step,remote.step)
  const lines=observations(id)
  for(const n of remote.marks)if(lines[n]&&!entry.notes.includes(lines[n]))entry.notes.push(lines[n])
  entry.sharedPhoto=remote.photo
 }
 return book
}
export function fieldDelta(room,id,photo){
 const entry=fieldBook(room)[id],lines=observations(id)
 return {recordId:id,step:entry.step,marks:entry.notes.map(t=>lines.indexOf(t)).filter(n=>n>=0),...(photo?{photo}:{})}
}
