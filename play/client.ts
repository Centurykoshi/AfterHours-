import {studio as turntable} from './studio.js'
import {toggleTorch,posture,takePhoto} from './world.js'
import {careerDesk} from './career.js'
import {watchDesk} from './watch.js'
import {profile,fieldBook,fieldDelta,mergeDesk} from './field.js'
import {announce,recordedLine,voiceButton,stopRecording} from './recordings.js'
import {setupCall,notifyPartner} from './call.js'
import {durableSession as sessionStorage, safeResume, storageNotice} from './local-storage.js'
import {localAction} from './local-action.js'
import {safeOnlineResume,makeOnlineTransport,makeOnlineSeatSession} from './online-session.js'
import {createRoomText,mountRoomText} from './room-text.js'
import {makePendingSeatClaims} from './pending-seat-claim.mjs'
import {venues} from './venues.js'
import {fx,tune,readAloud,stopReading} from './audio.js'
import {hoursFor,townTime,waitUntil,testRide,courier,dress,lighting,repair,start,update,place,mapData,travel,life,watchScene,switchView,firstPerson,cameraLabel} from './world.js'
const $=(s:string)=>document.getElementById(s) as any
const panel=$('panel'),current=()=>room.pages.at(-1)
let room,avatar=0,timer,pending=null,mode='',busy=false,transportMode='local',pollBusy=false,onlineFailed=false,onlineLast=0,moveSeq=-1
const roomText=createRoomText();let roomTextView=null,roomTextScope=null
const chatButton=$('room-chat'),chatDrawer=$('room-chat-drawer'),chatScrim=$('room-chat-scrim')
function closeRoomTextView(restoreFocus=true){if(roomTextView){roomTextView.destroy();roomTextView=null}if(chatDrawer){chatDrawer.dataset.open='false';chatDrawer.inert=true;chatDrawer.setAttribute('aria-hidden','true')}if(chatScrim)chatScrim.dataset.open='false';if(chatButton){chatButton.setAttribute('aria-expanded','false');if(restoreFocus&&!chatButton.hidden)chatButton.focus({preventScroll:true})}}
function openRoomText(){if(!roomText.read().available||panel.open||!chatDrawer)return false;if(roomTextView){roomTextView.focus();return true}chatDrawer.hidden=false;chatDrawer.inert=false;chatDrawer.dataset.open='true';chatDrawer.setAttribute('aria-hidden','false');if(chatScrim){chatScrim.hidden=false;chatScrim.dataset.open='true'}chatButton?.setAttribute('aria-expanded','true');roomTextView=mountRoomText($('room-text-host'),roomText);window.dispatchEvent(new Event('after-hours-chat-focus'));roomTextView.focus();return true}
function toggleRoomText(){if(roomTextView)closeRoomTextView();else openRoomText()}
if(chatButton&&chatDrawer){chatButton.onclick=toggleRoomText;if(chatScrim)chatScrim.onclick=()=>closeRoomTextView();$('room-chat-close').onclick=()=>closeRoomTextView();chatDrawer.addEventListener('focusin',()=>window.dispatchEvent(new Event('after-hours-chat-focus')));chatDrawer.addEventListener('keydown',e=>e.stopPropagation());roomText.subscribe(s=>{if(roomTextScope!==null&&roomTextScope!==s.scope)closeRoomTextView(false);roomTextScope=s.scope;chatButton.hidden=!s.available;chatDrawer.hidden=!s.available;if(chatScrim)chatScrim.hidden=!s.available;const badge=$('room-chat-unread');if(s.unread>Number(badge.textContent||0)&&!s.solo)fx('chat');badge.hidden=!s.unread;badge.textContent=s.unread>99?'99+':String(s.unread||'');chatButton.querySelector('span').textContent=s.solo?'Log':'Chat';chatButton.title=s.solo?'Private study log':'Chat';chatButton.setAttribute('aria-label',s.solo?'Open private study log':s.unread?'Open room chat, '+s.unread+' unread':'Open room chat');$('room-chat-title').textContent=s.solo?'Private study log':s.partner||'Room chat';$('room-chat-label').textContent=s.solo?'Only on this device':'Private room chat'})}
window.addEventListener('keydown',e=>{if(e.isComposing)return;if(e.key==='Escape'&&roomTextView&&!panel.open){e.preventDefault();e.stopPropagation();closeRoomTextView();return}if(e.key!=='Enter'||e.repeat||panel.open||!roomText.read().available)return;const target=e.target;if(target?.closest?.('input,textarea,select,button,a,summary,[contenteditable=true],[role=button]'))return;e.preventDefault();e.stopPropagation();openRoomText()},true)
function bindRoomText(r){roomText.setRoom(r?{code:r.code,key:r.key,seat:r.seat,avatar:r.avatar,solo:r.solo,id:r.id,born:r.born,storyVersion:r.story?.version,onlineMode:transportMode==='online'}:null)}
window.addEventListener('pagehide',e=>{closeRoomTextView(false);roomText.setRoom(null);if(!e.persisted)roomText.destroy()});window.addEventListener('pageshow',e=>{if(e.persisted)bindRoomText(room)});window.addEventListener('online',()=>roomText.wake());window.addEventListener('offline',()=>roomText.wake());window.addEventListener('storage',e=>{if(roomText.read().solo&&e.key?.startsWith('after-hours.study.v1.case.'))roomText.wake()});document.addEventListener('visibilitychange',()=>{if(!document.hidden)roomText.wake()})
const onlineTransport=makeOnlineTransport({onPayload:(r)=>{if(transportMode==='online'&&room){if(r.type!=='error'){connection(true);receive(r)}}},onFailure:()=>connection(false),canSend:()=>!document.hidden&&navigator.onLine!==false})
// UI health is measured from actual server receipts; a reserved seat is
// not evidence that its owner is currently connected.
let onlineRetrying=false,onlineUnavailable=false
function roomConnectionView({now,last,failed,retrying,unavailable,network,joined,partnerSeenAt}){
 const recent=Number.isFinite(last)&&last>0&&now-last<=8500
 const state=network===false?'offline':unavailable?'unavailable':retrying?'retrying':failed||!recent?'reconnecting':'connected'
 const label={offline:'You are offline · Room state kept',unavailable:'Room not confirmed · Check your connection',retrying:'Checking the room…',reconnecting:'Connection interrupted · Last room state kept',connected:'Room connection verified'}[state]
 const peer=!joined?'Partner · Seat not joined':Number.isFinite(partnerSeenAt)&&partnerSeenAt>0&&now-partnerSeenAt<=10000&&state==='connected'?'Partner · Recently active':'Partner · Seat joined (activity unconfirmed)'
 return {state,label,peer,retry:state!=='connected'}
}
function paintRoomConnection(){
 const box=$('online-state');if(!box)return
 if(transportMode!=='online'||!room){box.hidden=true;return}
 const value=roomConnectionView({now:Date.now(),last:onlineLast,failed:onlineFailed,retrying:onlineRetrying,unavailable:onlineUnavailable,network:navigator.onLine,joined:room.online,partnerSeenAt:room.partnerSeenAt})
 box.hidden=false;box.dataset.state=value.state
 const label=$('online-label'),peer=$('online-peer'),retry=$('online-retry')
 if(label&&label.textContent!==value.label)label.textContent=value.label
 if(peer&&peer.textContent!==value.peer)peer.textContent=value.peer
 if(retry){retry.hidden=!value.retry;retry.disabled=onlineRetrying||pollBusy||navigator.onLine===false;retry.textContent=onlineRetrying?'Checking…':'Retry connection'}
}
function connection(ok){
 if(transportMode!=='online')return
 if(!ok&&!onlineFailed)announce('Connection interrupted. Please retry.')
 onlineFailed=!ok
 if(ok){onlineLast=Date.now();onlineUnavailable=false}
 paintRoomConnection()
}
function connectionRejected(){
 if(transportMode!=='online'||!room)return
 onlineUnavailable=true;onlineFailed=true;paintRoomConnection()
}
async function retryRoomConnection(){
 if(transportMode!=='online'||!room||onlineRetrying||pollBusy||navigator.onLine===false)return false
 const scope=room.code+':'+room.seat+':'+room.key
 onlineRetrying=true;onlineUnavailable=false;pollBusy=true;paintRoomConnection()
 try{
  const accepted=await send('sync')
  if(transportMode==='online'&&room&&room.code+':'+room.seat+':'+room.key===scope&&accepted!==true)connection(false)
  return accepted
 }finally{pollBusy=false;onlineRetrying=false;paintRoomConnection()}
}
let tabStorage=null;try{tabStorage=window.sessionStorage}catch{}
const onlineSeats=makeOnlineSeatSession(tabStorage,sessionStorage)
const pendingClaims=makePendingSeatClaims(tabStorage,sessionStorage)
function onlinePointer(){return onlineSeats.resume()}
function activateTransport(next){if(room||busy)return false;onlineTransport.reset();transportMode=next;moveSeq=-1;onlineLast=0;onlineFailed=false;onlineUnavailable=false;onlineRetrying=false;return true}
function saveOnlinePointer(r){if(!onlineSeats.save({key:r.key,code:r.code}))tell('Online room open, but this browser could not save your tab reconnect key. Keep this page open.')}
function activePointer(){return transportMode==='online'?onlineSeats.active():sessionStorage.quay}
// These preferences change only the native HTML interface, not world
// graphics, physics or audio levels. Stored locally and applied on load.
const defaultAccess={scale:100,contrast:false,captions:false}
function parseAccessPrefs(value){
 return {scale:[100,115,130].includes(value?.scale)?value.scale:100,contrast:value?.contrast===true,captions:value?.captions===true}
}
let accessPrefs={...defaultAccess},captionTimer,lastCue='',lastCueAt=0
try{accessPrefs=parseAccessPrefs(JSON.parse(localStorage['quay.accessibility']||'null'))}catch{}
function clearCaption(){
 clearTimeout(captionTimer);const el=$('audio-caption'),live=$('caption-live')
 if(el){el.hidden=true;el.textContent=''}if(live)live.textContent=''
}
function applyAccessPrefs(){
 const root=document.documentElement
 root.dataset.uiScale=String(accessPrefs.scale)
 root.dataset.highContrast=String(accessPrefs.contrast)
 root.style.setProperty('--ui-type-scale',String(accessPrefs.scale/100))
 if(!accessPrefs.captions)clearCaption()
}
function setAccessPrefs(value){
 accessPrefs=parseAccessPrefs(value);try{localStorage['quay.accessibility']=JSON.stringify(accessPrefs)}catch{}
 applyAccessPrefs()
}
const cueLabels={thunder:'Distant thunder',cat:'Cat meows',dog:'Dog barks',bike:'Motorcycle starts',park:'Door shuts',start:'Car starts',stand:'Kickstand clicks',skid:'Tires skid',horn:'Horn sounds',rock:'Pebble clatters',bath:'Water splashes',brush:'Toothbrush scrubs',sleep:'Bedding rustles',repair:'Tools clink',radio:'Radio switch',chat:'New message',pin:'Map pin',ring:'Telephone rings',pencil:'Pencil scratches',stamp:'Case stamp',door:'Door opens or closes',find:'Item or evidence recorded',solve:'Deduction confirmed',paper:'Journal page rustles',crash:'Vehicle collision',glass:'Collision · Glass breaks'}
function showCue(kind){
 if(document.hidden||!accessPrefs.captions||!cueLabels[kind])return false
 const now=Date.now()
 if(lastCue===kind&&now-lastCueAt<550)return false
 lastCue=kind;lastCueAt=now
 const el=$('audio-caption'),live=$('caption-live')
 if(!el||!live)return false
 clearTimeout(captionTimer);el.textContent='[ '+cueLabels[kind]+' ]';el.hidden=false;live.textContent=cueLabels[kind]
 captionTimer=setTimeout(()=>clearCaption(),2400);return true
}
document.addEventListener('quay:cue',e=>showCue(e.detail))
applyAccessPrefs()

// First-room guide advances only from actual room state and local evidence
// actions. Skip/replay changes the tutorial, never the mystery or progress.
let guide=null,guidePaint=''
const guideKey=r=>'quay.guide:'+r.code+':'+r.seat
const guideSeenKey='quay.first-room-guide.v1'
function guideScope(r){return r.code+':'+r.seat+':'+r.pages.length}
function persistGuide(r){
 try{sessionStorage[guideKey(r)]=JSON.stringify(guide)}catch{}
}
function tutorialStart(r,replay=false,resume=false){
 if(!r)return false
 const scope=guideScope(r)
 if(!replay){
 try{const stored=JSON.parse(sessionStorage[guideKey(r)]||'null')
 if(stored&&stored.scope===scope&&stored.active===true&&(!localStorage[guideSeenKey]||stored.manual===true)){
 guide={scope,active:true,manual:stored.manual===true,journalOpened:stored.journalOpened===true,reviewBaseline:typeof stored.reviewBaseline==='string'?stored.reviewBaseline:''};guidePaint='';return true
 }
 if(resume||r.pages.length!==1||r.pages.at(-1).answers||localStorage[guideSeenKey])return false
 }catch{if(resume||r.pages.length!==1||r.pages.at(-1).answers)return false}
 }
 guide={scope,active:true,manual:replay,journalOpened:false,reviewBaseline:''};guidePaint='';persistGuide(r);return true
}
function tutorialActive(r=room){return !!r&&guide?.active===true&&guide.scope===guideScope(r)}
function tutorialStop(r,reason='skipped'){
 if(!r)return
 if(guide)guide.active=false
 try{localStorage[guideSeenKey]=reason}catch{}
 persistGuide(r);guidePaint=''
 const card=$('coach'),inside=$('coach-inline')
 if(card)card.hidden=true;if(inside)inside.hidden=true
}
const caseSuffix=r=>r.caseEpoch&&r.id!==r.originalCase?'-case'+r.id:''
function guideReviewSnapshot(r){
 if(r.story){const s=readStoryUi(r);return JSON.stringify([...s.pins].sort().concat('|',[...s.checked].sort()))}
 const found=new Set(r.pages.at(-1).spots.filter(s=>s.found).map(s=>s.id))
 let local
 try{local=typeof readJournalState==='function'?readJournalState(r):JSON.parse(sessionStorage['book'+r.code+caseSuffix(r)+'-'+r.seat+'-'+r.pages.length]||'null')}catch{}
 const pick=a=>Array.isArray(a)?[...new Set(a.filter(id=>found.has(id)))].sort((a,b)=>a-b):[]
 return JSON.stringify([pick(local?.pins),pick(local?.checked)])
}
function tutorialOpenedJournal(r){
 if(!tutorialActive(r)||guide.journalOpened||!(r.story?r.story.records.length:r.pages.at(-1).spots.some(s=>s.found)))return
 guide.journalOpened=true;guide.reviewBaseline=guideReviewSnapshot(r);persistGuide(r)
}
function guideStage(r,area){
 if(!tutorialActive(r))return null
 const a=r.pages.at(-1)
 if(r.story){if(r.story.closed)return {kind:'advanced'}
 if(!r.story.records.length){const at=r.story.resources.find(e=>!e.collected&&storyLocation(r,e.location)?.area===area);return at?{kind:'inspect',title:'Examine the scene',body:'Approach a marked source and use E / Interact. Examine its real details, then record the relevant observation.'}:{kind:'walk',title:'Follow your first lead',body:'Use the Case file to travel to the actual entrance. Enter the venue and follow its room doors.'}}
 if(!guide.journalOpened)return {kind:'journal',title:'Open your evidence file',body:'Your first source is filed. Open Journal → Evidence.'}
 if(guideReviewSnapshot(r)!==guide.reviewBaseline)return {kind:'done'}
 return {kind:'review',title:'Review or pin a clue',body:'In Journal → Evidence, choose Pin or Mark reviewed on a filed source.'}}
 if(a.answers)return {kind:'advanced'}
 if(!a.spots.some(s=>s.found)){
 const local=a.spots.find(s=>!s.found&&Math.floor(s.id/4)===area)
 return local?{kind:'inspect',title:'Inspect a marked object',body:'Approach an object in the scene and use E / Interact. If a record opens, examine it and choose its actual transcription.'}:
 {kind:'walk',title:'Follow your first lead',body:'Click a gold ◆ case-house marker or walk with WASD / the touch joystick. Use E / Interact to enter, or Map to travel.'}
 }
 if(!guide.journalOpened)return {kind:'journal',title:'Open your evidence file',body:'You have filed a real clue. Open Journal → Evidence to review the record.'}
 if(guideReviewSnapshot(r)!==guide.reviewBaseline)return {kind:'done'}
 return {kind:'review',title:'Review or pin a clue',body:'In Journal → Evidence, choose Pin or Mark reviewed on a found record. These are your private investigation notes.'}
}
function updateTutorial(){
 if(!room||!guide?.active)return
 if(!tutorialActive(room)){tutorialStop(room,'advanced');return}
 if(document.hidden)return
 const d=mapData(),next=guideStage(room,d.area)
 if(!next)return
 if(next.kind==='done'||next.kind==='advanced'){
 tutorialStop(room,next.kind==='done'?'completed':'advanced')
 if(next.kind==='done')tell('Guide complete · Continue the investigation.')
 return
 }
 const card=$('coach');if(!card)return
 if(guidePaint!==next.kind+next.body){guidePaint=next.kind+next.body;$('coach-title').textContent=next.title;$('coach-text').textContent=next.body}
 card.hidden=false
}
function tutorialInline(r){
 if(!tutorialActive(r)||!r.pages.at(-1).spots.some(s=>s.found))return ''
 if(typeof readJournalState==='function'&&readJournalState(r).prefs?.section!=='Evidence')return ''
 tutorialOpenedJournal(r)
 return '<section class="coach-inline" id="coach-inline"><div><small>Investigation guide</small><strong>Review your acquired record</strong><p>Choose Pin or Mark reviewed on a found clue. You can change that decision anytime.</p></div><button id="coach-skip-inline" type="button">Skip guide</button></section>'
}
function replayHelp(){
 if(room){tutorialStart(room,true);panel.close();updateTutorial()}
 else{try{localStorage.removeItem(guideSeenKey)}catch{};tell('Guide will show in your next new case.');panel.close()}
}
function settings(){
 show('settings','<small>After Hours · Preferences</small><h2>Accessibility & help</h2><section class="setting-group"><h3>Interface size</h3><label for="ui-scale">Reading and control text</label><select id="ui-scale"><option value="100">Standard · 100%</option><option value="115">Larger · 115%</option><option value="130">Large · 130%</option></select><p>Game camera and map geometry stay unchanged.</p></section><section class="setting-group"><label class="setting-check"><span><b>High contrast interface</b><small>Stronger panels, text and focus indicators</small></span><input type="checkbox" id="ui-contrast"></label><label class="setting-check"><span><b>Nonverbal captions</b><small>Door, evidence, journal and collision cues; works muted</small></span><input type="checkbox" id="ui-captions"></label></section><section class="setting-group"><h3>Recorded voices · elevenlabs.io</h3><label class="setting-check"><span>Speak character dialogue<small>Use recorded lines and device voices for other conversations.</small></span><input type="checkbox" id="auto-dialogue"></label><label class="setting-check"><span>Spoken navigation alerts<small>Personal, noncommercial voice recordings</small></span><input type="checkbox" id="spoken-cues"></label></section><section class="setting-group"><h3>First-room guide</h3><p>Step-by-step help follows the actual clue and journal actions. Replay without losing the case.</p><button id="settings-replay">'+(room?'Replay guide':'Show guide next case')+'</button></section><div class="settings-footer"><button id="settings-reset">Restore defaults</button><button id="settings-done" class="hot">Done</button></div><p id="settings-saved" role="status"></p>')
 $('auto-dialogue').onchange=()=>{localStorage['quay.autoDialogue']=$('auto-dialogue').checked?'yes':'no';stopRecording();stopReading()}
 $('spoken-cues').onchange=()=>{localStorage['quay.spokenCues']=$('spoken-cues').checked?'yes':'no';stopRecording()}
 const controls=()=>{
 $('auto-dialogue').checked=localStorage['quay.autoDialogue']!=='no'
 $('spoken-cues').checked=localStorage['quay.spokenCues']!=='no'
 $('ui-scale').value=String(accessPrefs.scale);$('ui-contrast').checked=accessPrefs.contrast;$('ui-captions').checked=accessPrefs.captions
 }
 const changed=()=>{setAccessPrefs({scale:Number($('ui-scale').value),contrast:$('ui-contrast').checked,captions:$('ui-captions').checked});$('settings-saved').textContent='Preferences updated.'}
 controls();$('ui-scale').onchange=changed;$('ui-contrast').onchange=changed;$('ui-captions').onchange=changed
 $('settings-reset').onclick=()=>{localStorage['quay.autoDialogue']='yes';localStorage['quay.spokenCues']='yes';setAccessPrefs(defaultAccess);controls();$('settings-saved').textContent='Default preferences restored.'}
 $('settings-replay').onclick=replayHelp;$('settings-done').onclick=()=>panel.close()
}
function tell(text){
 announce(text)
 clearTimeout(timer);$('toast').textContent=text
 timer=setTimeout(()=>$('toast').textContent='',4500)
}
let clearBench=null
function closeBench(){clearBench?.();clearBench=null}
function show(kind,html){
 closeBench()
 stopReading();stopRecording()
 if(kind!==mode&&kind!=='field-note'&&kind!=='speech')fx('paper')
 if(storyReconstruction){storyReconstruction.destroy();storyReconstruction=null}
 const wasOpen=panel.open,oldMode=mode
 panel.className=kind;mode=kind;$('error').textContent='';$('page').innerHTML=html
 const heading=$('page').querySelector('h2,h3,.speaker')
 if(heading){heading.id='panel-title';heading.tabIndex=-1;panel.setAttribute('aria-labelledby',heading.id)}
 else panel.removeAttribute('aria-labelledby')
 if(!wasOpen)panel.showModal()
 if(heading&&(!wasOpen||oldMode!==kind))heading.focus({preventScroll:true})
 panel.scrollTop=0
}
$('close').onclick=()=>panel.close()
panel.onclose=()=>{if(!panel.open){closeBench();stopReading();stopRecording(true);mode='';if(storyReconstruction){storyReconstruction.destroy();storyReconstruction=null}}}
panel.onclick=e=>{if(e.target===panel&&e.clientX<panel.getBoundingClientRect().left)panel.close()}
// Every authored case is available independently. Solved markers are history, not admission.
const unlocked=i=>Number.isInteger(i)&&i>=0&&i<$('cases').length
let draft=[],draftAct=-1,extra=0
function listenButton(parent,label,text,speaker='',automatic=false){
 if(!window.speechSynthesis)return
 const b=document.createElement('button')
 b.textContent=label;b.className='listen-line'
 b.onclick=()=>{
  if(b.textContent==='Stop reading'){stopReading();return}
  if(localStorage.sound==='off'){b.textContent='Enable audio first';return}
  stopRecording()
  if(!readAloud(text,()=>{b.textContent=label},speaker)){b.textContent='English device voice unavailable';return}
  b.textContent='Stop reading'
 }
 parent.append(b)
 if(automatic&&localStorage['quay.autoDialogue']!=='no'&&localStorage.sound!=='off')b.click()
}
function talk(name,line,opts=[]){speech(name,line,opts,true)}
function speech(name,line,opts=[],person=false){
 // Keep the real game visible behind a lower conversation card. Only the
 // existing line-break separators are interpreted; case/NPC text stays text.
 show('speech','<header class="conversation-head"><span>Conversation</span><h2 class="speaker"></h2></header><p class="dialogue-line"></p><section id="responses" aria-label="Responses"></section>')
 $('page').querySelector('.speaker').textContent=name
 $('page').querySelector('.dialogue-line').textContent=String(line??'').replace(/<br\s*\/?\s*>/gi,'\n')
 const head=$('page').querySelector('.conversation-head'),words=$('page').querySelector('.dialogue-line').textContent
 const fallback=()=>{head.querySelector('.listen-line')?.remove();listenButton(head,'Listen',words,person?name:'',person)}
 if(!recordedLine(head,words,person,fallback))fallback()
 for(const [label,fn] of (opts.length?opts:[['Continue',()=>panel.close()]])){
 const b=document.createElement('button');b.textContent=label;b.onclick=fn;$('responses').append(b)
 }
}
function points(){$('score').textContent=(room.points+extra)+' pts'}
const districts={83:['Lotus Pond','I found a note under the pier. The missing bell left on a red vehicle just before six. Our suspects are Tara, Jo and Ravi. Can you find who took it?'],16:['West End','My camera saw Jo leave in a blue car. Tara and Ravi both had red vehicles. The clock on the camera was right.'],66:['North End','I signed Tara in here at five thirty. We worked together until seven. Ravi was due at six but never showed up.']}
function witness(r){
 const key='bell'+room.code
 const seen=JSON.parse(sessionStorage[key]||'[]')
 const entry=districts[r.k]
 if(entry&&!seen.includes(r.k))seen.push(r.k)
 sessionStorage[key]=JSON.stringify(seen)
 const text=entry?entry[1]:'The brass bell has vanished from the boat house. Talk to the residents at Lotus Pond, West End and North End. The Map can take you there.'
 const opts=[]
 if(sessionStorage[key+'win'])return talk(r.name,'You got our bell back. It rings every morning at six now.')
 if(seen.length===3){
 for(const name of ['Tara','Jo','Ravi'])opts.push([name,()=>{
 if(name!=='Ravi')return talk(r.name,name==='Jo'?'Jo drove a blue car. The vehicle was red.':'Tara was at North End the whole time.',[['Reconsider',()=>witness(r)]])
 extra+=75;sessionStorage['bonus'+room.code]=extra;points();sessionStorage[key+'win']='yes';fx('solve')
 speech('The missing bell · +75 pts','Ravi opens his van. There’s the bell, wrapped in a towel. “I only wanted one morning to sleep in.”')
 }])
 }else opts.push(['Open map',map])
 opts.push(['Compare statements',()=>speech('The missing bell · '+seen.length+'/3',seen.map(k=>districts[k].join(' — ')).join('<br><br>')||text,[['Back',()=>witness(r)]] )])
 talk(r.name+' · The missing bell · '+seen.length+'/3',text+(seen.length===3?' Who took the bell?':'<br>Still to visit — '+Object.keys(districts).filter(k=>!seen.includes(+k)).map(k=>districts[k][0]).join(', ')),opts)
}

// Authored statements live on the server. Only the seat's actual acquired
// clues are offered for a challenge, never the hidden answer or target.
function interviewLeads(){
 const a=current(),topics=(a.interviews||[]).filter(t=>t.active&&!t.challenged)
 if(!topics.length)return speech('Interview leads','No open witness interviews for your current case file.',[['Review journal',journal]])
 speech('Interview leads','Speak with these witnesses in town. Their recollection is not proof; compare it with your own evidence.',topics.map(t=>{
  const v=venues.find(v=>v.id===t.venue)
  return [(t.heard?'Revisit ':'Visit ')+(v?.name||t.host)+' · '+t.title,()=>openInterview(t.id)]
 }).concat([['Review journal',journal]]))
}
async function openInterview(topicId){
 const t=(current().interviews||[]).find(t=>t.id===topicId)
 if(!t||!t.active)return
 const v=venues.find(v=>v.id===t.venue)
 if(!v)return
 if(mapData().area!==v.id){
  return speech(t.host+' · '+v.name,'Visit the witness in the building to ask about '+t.title.toLowerCase()+'.',[
   ['Travel to '+v.name,()=>{panel.close();travel(v.x,v.z+4.26)}],['Review journal',journal]])
 }
 // The regular NPC marker/venue action invokes this same function.
 if(!t.heard)await send('interview',{topic:t.id})
 const seen=(current().interviews||[]).find(x=>x.id===topicId)
 if(!seen?.heard)return
 showInterview(seen)
}
function showInterview(t){
 const v=venues.find(v=>v.id===t.venue)
 if(!v)return
 const note='witness.'+room.code+'.'+room.id+'.'+room.pages.length+'.'+t.id
 const visits=Number(sessionStorage[note]||0)
 sessionStorage[note]=String(visits+1)
 const title=t.host+' · '+t.title
 if(t.challenged)return talk(title,t.correction,[['Review journal',journal],['Back to host',()=>visit('host',v)]])
 talk(title,(visits>1?'“You already asked me that.” They look at the door. ':visits?'They hesitate before repeating the account. ':'')+t.claim+'<br><br>'+t.followup,[
  ['Present evidence',()=>showInterviewEvidence(t.id)],['Review journal',journal],['Back to host',()=>visit('host',v)]])
}
function showInterviewEvidence(id){
 const t=(current().interviews||[]).find(t=>t.id===id)
 if(!t?.heard||!t.active)return
 if(t.challenged)return showInterview(t)
 const options=(t.evidenceOptions||[]).map(e=>[e.label,async()=>{
  await send('challenge',{topic:t.id,evidence:e.id})
  const updated=(current().interviews||[]).find(x=>x.id===id)
  if(updated?.challenged){fx('find');showInterview(updated)}
  // On a mismatched record the normal server error remains on screen.
 }])
 talk(t.host+' · Cross-check the statement',t.claim+'<br><br>'+(options.length?'Which acquired record directly corrects this statement?':'Find and file evidence first, then return to the witness.'),options.concat([['Back to interview',()=>showInterview(t)],['Review journal',journal]]))
}

// Retries are scoped to the original case and seat. Field updates only
// advance steps and union marks, so replay after a lost receipt is safe.
let deskTimer,flushing=false,threadStart=''
const queueKey=r=>'quay.queue.'+[r.code,r.born,r.id,r.seat].join('.')
function pendingDesk(r){
 try{return JSON.parse(sessionStorage[queueKey(r)]||'{}')}catch{return {}}
}
function queueField(r,id,photo){
 if(r.solo||!storySame(r)||room.caseEpoch!==r.caseEpoch)return
 const queue=pendingDesk(r)
 queue[id]=fieldDelta(r,id,photo||queue[id]?.photo)
 try{sessionStorage[queueKey(r)]=JSON.stringify(queue)}catch{return tell('Field notes are local. Storage full.')}
 clearTimeout(deskTimer);deskTimer=setTimeout(flushDesk,160)
}
async function flushDesk(){
 const r=room
 if(flushing||!r||r.solo||!r.story||navigator.onLine===false)return
 const item=Object.values(pendingDesk(r))[0] as any
 if(!item)return
 flushing=true
 try{
  const reply=await onlineTransport.request({type:'field',code:r.code,key:r.key,index:0,caseEpoch:r.caseEpoch||0,...item})
  if(!storySame(r)||room.caseEpoch!==r.caseEpoch)return
  if(reply.type==='room'){
   const q=pendingDesk(r)
   if(JSON.stringify(q[item.recordId])===JSON.stringify(item)){
    delete q[item.recordId];sessionStorage[queueKey(r)]=JSON.stringify(q)
   }
   connection(true);receive(reply);notifyPartner()
  }else{
   tell('Field note pending. Reopen the current scene.')
   return
  }
 }catch{connection(false)}
 finally{flushing=false}
 if(room&&room.story&&!room.solo&&Object.keys(pendingDesk(room)).length){
  clearTimeout(deskTimer);deskTimer=setTimeout(flushDesk,onlineFailed?4800:750)
 }
}
function threadPanel(r,btn){
 const records=r.story.records
 const title=id=>records.find(x=>x.id===id)?.title
 if(!title(threadStart))threadStart=''
 const threads=r.board.links.map(key=>{
  const pair=key.split('|')
  return '<article class="thread">'+btn(pair.map(title).join(' ↔ ')+' · Remove',()=>send('board',{items:pair,present:false}))+'</article>'
 }).join('')
 return '<section class="thread-board"><small>Shared board · '+r.board.links.length+' threads</small><h3>Working theories</h3>'+threads+
 (records.length<2?'<p>File two sources to draw a thread.</p>':'<p>Connect two sources to discuss a theory. Test it below to establish a finding.</p><div class="tools">'+records.map(e=>btn(e.title,()=>{
  const from=threadStart
  threadStart=from?'':e.id
  if(from&&from!==e.id)send('board',{items:[from,e.id],present:true})
  murderJournal()
 },threadStart===e.id?'active':'')).join('')+'</div>')+'</section>'
}

async function workSurface(request){
 const origin=room
 show('field-lab','<section id="bench"><p>Opening field kit…</p></section>')
 const host=$('bench')
 const alive=()=>host.isConnected&&panel.open&&storySame(origin)&&origin.caseEpoch===room.caseEpoch
 const read=()=>{if(alive())return send('murder-examine',request)}
 try{
  const {bench}=await import('./bench.js')
  if(alive())clearBench=bench(host,room,request.recordId,read,thumb=>queueField(origin,request.recordId,thumb))
 }catch{
  if(!alive())return
  host.innerHTML='<p>3D close-up unavailable on this device.</p><button>Inspect written source</button>'
  host.querySelector('button').onclick=read
 }
}
const career=careerDesk({show,panel,travel,mapData,fx,dress,tell,courier,setWaypoint,townTime,testRide,solo:()=>room?.solo,watch:()=>nightWatch.open('Breakwater')})
const nightWatch=watchDesk({career,get:()=>room,show,panel,send,fx,mapData,travel,watchScene,setWaypoint,tell,readAloud})
function examineCopy(title,text){
 const type=/reel|film|tape|recording/i.test(title)?'reel':/key|lock/i.test(title)?'key':'file'
 show('exhibit','<small>Evidence desk · Study copy</small><h2>'+escapeText(title)+'</h2><section id="turntable"><canvas tabindex="0" aria-label="Rotate exhibit" width="720" height="300" style="width:100%;touch-action:none;cursor:grab"></canvas><div class="tools"><button data-flip>Turn over</button><button data-zoom>Magnify</button><button id="return-book">Journal</button></div><p><output aria-live="polite"></output></p></section>')
 turntable($('turntable'),{type,text},'evidence',null)
 $('return-book').onclick=journal
}
const printsKey='quay.contact.v1'
function album(){
 let items=[]
 try{items=JSON.parse(localStorage.getItem(printsKey)||'[]').filter(i=>i?.url?.startsWith('data:image/jpeg;base64,'))}catch{}
 show('album','<small>Private · On this device</small><h2>Scene photographs</h2><p>Camera captures the world without the interface. The last eight photographs stay on this device.</p><button id="photo-new" class="hot">Take photograph</button><section id="prints"></section>')
 for(const item of items){
  const fig=document.createElement('figure'),img=document.createElement('img'),cap=document.createElement('figcaption')
  img.src=item.url;img.alt=item.label;img.style.width='100%';img.loading='lazy';cap.textContent=item.label
  fig.append(img,cap);$('prints').append(fig)
 }
 $('photo-new').onclick=()=>{panel.close();takePhoto((url,label)=>{
  try{localStorage.setItem(printsKey,JSON.stringify([{url,label},...items].slice(0,8)));fx('stamp');album()}catch{tell('No storage available for this photograph.')}
 })}
}
function fieldTools(){
 show('toolsheet','<small>Lantern Quay</small><h2>Field kit</h2><div class="case-menu-actions"><button id="torch">Flashlight · F</button><button id="album">Scene camera</button><button id="desk">Evidence desk</button><button id="calls">Dispatch</button><button id="pose">Lean back</button><button id="coffee">Drink coffee</button></div><p>Walk to stand up. Find a bench to sit. When driving, use Z and X for indicators and H for the horn.</p>')
 $('torch').onclick=()=>{panel.close();toggleTorch()}
 $('album').onclick=album;$('desk').onclick=pinboard;$('calls').onclick=()=>nightWatch.open('Dispatch')
 for(const id of ['pose','coffee'])$(id).onclick=()=>{panel.close();posture(id==='pose'?'lean':'coffee')}
}
function interact(kind,r){
 if(kind==='feedback')return tell(r)
 if(kind==='coffee')return speech(r,'Fresh coffee from the night shift. First cup is on the house.',[['Take a cup',()=>{panel.close();posture('coffee')}],['Visit the market',()=>career.open('Market')]])
 if(kind==='career')return career.open(r)
 if(kind==='night')return nightWatch.open(r)

 if(kind==='murder-examine'){if(room?.story&&r?.recordId)return profile(r.recordId)?workSurface(r):send('murder-examine',r);return}

 if(kind==='parkFirst'){tell('Park your vehicle safely before travelling.');return}
 if(kind==='travelBlocked'){tell('No clear destination nearby. Try a different entrance or street.');return}
 if(kind==='blockedVehicle'){announce('No room to enter or exit here. Move to a clear side of the vehicle.');tell('Move to a clear side. On the bike, steer straight back to reverse.');return}
 if(kind==='damage'){tell('Windshield shattered · Visit Motor Works on the map for repairs.');return}
 if(kind==='host'||kind==='shelf')return visit(kind,r)
 const a=current()
 if(kind==='routine'){
 life(r)
 speech('Home · '+r,{'Sleep':'Morning light spills across the bedroom. You wake up at seven, fully rested.','Brush teeth':'Mint toothpaste, a clean toothbrush and a much better morning.','Take a bath':'The last of the street dust swirls away. Hygiene restored.','Radio':'Lantern Quay FM · Press R to toggle the radio anywhere in town.','Read':'Ten quiet minutes with a detective novel. You feel a bit more rested.'}[r]);return
 }
 const tip=a.spots.find(s=>!s.found),where=tip&&place(room.id,tip.id).split(' · ')
 const key='visit-'+room.code+'-'+room.pages.length+'-'+kind+'-'+r.k
 const prize=()=>{if(!sessionStorage[key]){sessionStorage[key]='1';extra+=5;sessionStorage['bonus'+room.code]=extra;points();fx('find')}}
 if(kind==='pet'){
 const cat=r.kind==='cat'
 fx(r.kind)
 speech(r.name+' · '+r.kind,cat?'The cat blinks slowly and nudges your hand.':'A wagging tail. A muddy paw. A clear invitation.',[['Pet '+r.name,()=>{fx(r.kind);prize();speech(r.name,cat?'A warm purr. '+r.name+' rolls onto the pavement.':'You scratch behind both ears. '+r.name+' leans against your knee.')}],['Follow tracks',()=>talk(r.name,'Look closely at the area and check anything out of place. The tracks are not a verified clue.')]]);return
 }
 fx('talk')
 const memory='quay.friend.'+r.k+'.'+r.name
 let visits=0
 try{visits=Number(localStorage.getItem(memory))||0;localStorage.setItem(memory,String(visits+1))}catch{}
 const greetings=['I was opening the shop when I saw the lights. You’re the detective, right?','Keep off the grass by the pond. I lost a shoe in there last week.','You just missed the last bus. Lucky you brought wheels.','The lamps come on at dusk. You can see the street reflected in the water.','I know that look. You’re working on '+room.title+', aren’t you?','I heard the radio host asking about you. Have you got a minute?']
 talk(r.name,(visits?'Back again, detective. ':'')+(r.routine?'I’m '+r.routine+'. ':'')+greetings[(r.k+visits)%6],[['Ask for a lead',()=>{
 prize();talk(r.name,tip?'I wasn’t a direct witness. Look for independent records and compare their details before drawing a conclusion.':'You’ve gathered your marked evidence. Compare the records before making a theory.',[['Present theory',deduce],['My journal',journal]])
 }],...((a.interviews||[]).some(t=>t.active&&!t.challenged)?[['Witness leads',interviewLeads]]:[]),['The missing bell',()=>witness(r)],['Ask about town',()=>talk(r.name,['Your house is a block south of the crossroads. Blue roof with flower pots.','Your red car has two little lights on the roof. The others belong to neighbours.','Open the map and pick a place to travel there.','The radio host keeps asking about a bicycle. Try pressing R.'][r.k%4])],['Present theory',deduce]])
}
function result(){
 const a=current(),done=room.pages.length===4
 speech((done?'Case closed':'Correct deduction')+' · '+(room.points+extra)+' pts',a.reveal,[[done?'Back to cases':room.ready[room.seat]?'Waiting for partner':'Next act',()=>done?quit():send('next')],['See proof',()=>{tab=5;query='';filter='All';journal()}]])
}
function evidenceLabel(r,a){
 return (r.solo?'Evidence: ':'Team evidence: ')+Math.min(a.evidenceCount,a.evidenceTarget)+'/'+a.evidenceTarget
}
function deduce(){
 if(room?.story)return openStorySection(room.story.closed?'Resolution':'Accuse')
 const a=current()
 if(a.answers)return result()
 if(a.leadsLeft||!room.solo&&!room.online){
 speech('Case desk',
 !room.solo&&!room.online?'Invite your partner with the room code. You can keep searching while you wait.':evidenceLabel(room,a)+'. File '+a.leadsLeft+' more to unlock deduction.'+(room.solo?'':' Either detective can collect them.'),
 [['Free hint',pocketHint],['Map',map],['Review clues',()=>{tab=1;journal()}],...(!room.solo&&!room.online?[['Copy room code',()=>$('code').click()]]:[])])
 panel.classList.add('case-desk')
 return
 }
 if(draftAct!==room.pages.length){draftAct=room.pages.length;draft=a.fields.map(()=>[])}
 const i=a.choices.findIndex((c,j)=>draft[j].length<c.count),opts=[]
 if(i>=0){
 for(const word of a.choices[i].options)if(!draft[i].includes(word))opts.push([word,()=>{draft[i].push(word);fx('paper');deduce()}])
 }else opts.push(['Confirm theory',()=>send('answer',{values:draft.map(xs=>xs.join(' '))})])
 if(draft.some(xs=>xs.length))opts.push(['Undo',()=>{draft.slice().reverse().find(xs=>xs.length).pop();deduce()}],['Clear',()=>{draftAct=-1;deduce()}])
 opts.push(['Review clues',journal])
 speech(i<0?'Ready to submit':a.choices[i].count===1?a.fields[i]:a.fields[i]+' · '+(draft[i].length+1)+' / '+a.choices[i].count,
 i<0?'Check your theory against the evidence, then confirm it.':a.choices[i].count===1?'Choose the explanation supported by your evidence.':'Choose the next slot. You can undo or clear your theory.',opts)
 panel.classList.add('deduction')
 const slots=document.createElement('section');slots.className='deduction-slots';slots.setAttribute('aria-label','Your current theory')
 a.fields.forEach((field,j)=>{
 const row=document.createElement('div');row.className='slot-row'
 const label=document.createElement('h3');label.textContent=field;row.append(label)
 const cells=document.createElement('div');cells.className='slot-cells'
 for(let k=0;k<a.choices[j].count;k++){
 const cell=document.createElement('span');cell.className='slot'+(draft[j][k]?' filled':i===j&&k===draft[j].length?' active':'')
 cell.textContent=(k+1)+' · '+(draft[j][k]||'—');cells.append(cell)
 }
 row.append(cells);slots.append(row)
 })
 $('responses').before(slots)
}
const MAP_HALF_X=208,MAP_HALF_Z=132,MAP_SCALE=3
let mapPaper,waypoint=null,waypointRoom='',mapChoice=null,liveMap=null
const clampMap=(v,limit)=>Math.max(-limit,Math.min(limit,v))
function townPosition(d,area,x,z){
 if(area===-1)return {x,z,inside:false}
 const storyLoc=room?.story?.locations.find(l=>l.area===area),venue=venues.find(v=>v.id===(storyLoc?.parentArea??area)),at=venue?[venue.x,venue.z]:area===3?d.home:d.houses[area]
 // Interiors use a local coordinate system. Mark the actual exterior door,
 // never plot an interior's local x/z as a false town position.
 return at?{x:at[0],z:at[1]+4.15,inside:true,area}:null
}
function navState(d){
 const player=townPosition(d,d.area,d.p.x,d.p.z)
 const partner=Array.isArray(d.partner)&&d.partner.length>=4&&d.partner.slice(0,4).every(Number.isFinite)?townPosition(d,d.partner[0],d.partner[1],d.partner[2]):null
 return {player,partner,heading:Number.isFinite(d.facing)?d.facing:0}
}
function readWaypoint(){
 const id=room?room.code+':'+room.seat:''
 if(waypointRoom!==id){
 waypointRoom=id;waypoint=null
 try{const w=JSON.parse(sessionStorage['waypoint:'+id]||'null')
 if(w&&Number.isFinite(w.x)&&Number.isFinite(w.z)&&Math.abs(w.x)<=MAP_HALF_X&&Math.abs(w.z)<=MAP_HALF_Z&&typeof w.label==='string')waypoint={x:w.x,z:w.z,label:w.label.slice(0,100)}
 }catch{}
 }
 return waypoint
}
function setWaypoint(w){
 readWaypoint();waypoint=w?{x:clampMap(w.x,MAP_HALF_X),z:clampMap(w.z,MAP_HALF_Z),label:String(w.label).slice(0,100)}:null
 try{if(waypoint)sessionStorage['waypoint:'+waypointRoom]=JSON.stringify(waypoint);else sessionStorage.removeItem('waypoint:'+waypointRoom)}catch{}
 paintMiniMap()
}
function navigationPins(d,a){
 const pins=[...nightWatch.pins()]
 if(room?.story){
 for(const l of room.story.locations){const p=storyDestination(room,l);if(p){p.kind='case';p.detail+=' · Known investigation location';pins.push(p)}}
 }else d.houses.forEach(([x,z],i)=>{
 const spots=a.spots.filter(s=>Math.floor(s.id/4)===i),left=spots.filter(s=>!s.found).length
 pins.push({id:'case-'+i,kind:left?'lead':'case',label:d.names[i],detail:left?left+' evidence locations left':spots.length?'Evidence complete':'Case location',x,z:z+4.15})
 })
 for(const v of venues){
 const known=pins.find(p=>p.label===v.name&&Math.hypot(p.x-v.x,p.z-v.z-4.26)<1)
 if(known){known.detail+=' · '+hoursFor(v).label;known.publicVenue=true}
 else pins.push({id:'venue-'+v.id,kind:'venue',label:v.name,detail:'Public interior · '+hoursFor(v).label,x:v.x,z:v.z+4.26})
 }
 pins.push(...career.atlas())
 for(const t of a.interviews||[]){
 if(!t.active||t.challenged)continue
 const v=venues.find(v=>v.id===t.venue)
 if(v)pins.push({id:'witness-'+t.id,kind:'witness',label:t.host+' · '+t.title,detail:v.name+(t.heard?' · Present evidence':' · Interview'),x:v.x,z:v.z+4.26})
 }
 pins.push({id:'home',kind:'home',label:'Home',detail:'Your house',x:d.home[0],z:d.home[1]+4.15})
 for(const v of d.rides.slice(1))pins.push({id:'ride-'+(v.id??v.label),kind:'vehicle',label:v.label,detail:room?.solo?'Your transport':v.owner===null?'Shared transport · available':v.owner===room?.seat?'Shared transport · yours':'Shared transport · partner driving',x:v.x,z:v.z})
 for(const [label,x,z] of [['Lotus Pond',32,26],['North End',0,-116],['West End',-160,3],['South End',0,124]])pins.push({id:'district-'+label,kind:'district',label,detail:'Town landmark',x,z})
 return pins
}
function mapBackground(d){
 const key=JSON.stringify(d.houses)
 if(mapPaper?.dataset.key===key)return mapPaper
 const canvas=document.createElement('canvas')
 canvas.dataset.key=key
 canvas.width=416*MAP_SCALE;canvas.height=264*MAP_SCALE
 const g=canvas.getContext('2d'),W=canvas.width,H=canvas.height
 // One seeded print per town layout, shared by the atlas and pocket map.
 let seed=3517
 const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 const paper=g.createImageData(W,H)
 for(let y=0,k=0;y<H;y++)for(let x=0;x<W;x++){
  const u=x/W,v=y/H,edge=Math.min(u,v,1-u,1-v)
  const crease=Math.min(Math.abs(u-.333),Math.abs(u-.667),Math.abs(v-.5))
  const tone=16*(rand()-.5)+2*Math.sin(x*.049+y*.025)+2*Math.cos(y*.073-x*.02)-24*Math.exp(-edge*34)-11*Math.exp(-crease*150)+(crease<.001?20:0)
  paper.data[k++]=233+tone;paper.data[k++]=209+tone;paper.data[k++]=171+tone;paper.data[k++]=255
 }
 g.putImageData(paper,0,0)
 g.scale(MAP_SCALE,MAP_SCALE);g.translate(208,132)
 g.lineJoin='round';g.lineCap='round'
 for(let i=0;i<5800;i++){
  g.fillStyle=i%2?'#65351024':'#fff4d72b'
  g.fillRect(rand()*416-208,rand()*264-132,rand()*.75,.12+rand()*.3)
 }
 // Blocks between consecutive streets. Keep the actual through roads open.
 for(const {x,z} of d.streets){
  const left=x-16+(Math.abs(x-16)===16?2.55:1.4),right=x+16-(Math.abs(x+16)===16?2.55:1.4)
  const top=z-21+(z===24?2.65:1.5),bottom=z+3-(z===0?2.65:1.5)
  g.strokeStyle='#503929bd';g.lineWidth=.35
  g.beginPath();g.roundRect(left,top,right-left,bottom-top,1+rand());g.stroke()
  g.fillStyle='rgba(109,70,40,'+(.018+rand()*.065)+')';g.fill()
  g.strokeStyle='#62422d65';g.lineWidth=.23
  g.beginPath();g.moveTo(left,top+6);g.lineTo(right,top+6)
  for(let i=1;i<3;i++){let a=left+(right-left)*i/3;g.moveTo(a,top+6);g.lineTo(a,bottom)}
  g.stroke()
 }
 for(const l of d.lots){
  const w=4.8+rand()*2,h=l.tower?7:3.3+rand()*2
  g.save();g.translate(l.x,l.z);g.rotate((rand()-.5)*.048)
  g.strokeStyle='#52382b';g.lineWidth=.31;g.fillStyle=l.tower?'#70523d6b':'#ead1a9'
  g.beginPath();g.moveTo(-w/2,h/2);g.lineTo(-w/2,-h/2);g.lineTo(.5,-h/2)
  g.lineTo(.5,-h/2+(l.k%3?1.4:0));g.lineTo(w/2,-h/2+(l.k%3?1.4:0));g.lineTo(w/2,h/2);g.closePath();g.fill();g.stroke()
  if(l.k%3===0)g.strokeRect(-2,-h/2-3,2.6,1.8)
  g.restore()
 }
 for(const [x,z] of d.houses){g.fillStyle='#57382c';g.fillRect(x-3,z-2.3,6,4.6)}
 for(const p of d.parks){
  g.save();g.translate(p.x,p.z);g.rotate((rand()-.5)*.22)
  const phase=rand()*6.28
  for(const r of [1.15,1,.88]){
   g.beginPath()
   for(let i=0;i<64;i++){
    const a=i*Math.PI/32,k=r*(1+.085*Math.sin(3*a+phase)+.06*Math.cos(5*a-phase))
    g.lineTo(9.7*k*Math.cos(a),4.7*k*Math.sin(a))
   }
   g.closePath();g.strokeStyle=r===1?'#463c30':'#5d605760';g.lineWidth=r===1?.46:.27
   if(r===1){g.fillStyle='#929b8c';g.fill()}
   g.stroke()
  }
  g.restore()
 }
 // Engraved district names, with the paper visible around the type.
 g.textAlign='center';g.textBaseline='middle'
 for(const [name,x,z,a] of [['WEST END',-143,-78,-.09],['NORTH END',-12,-84,.035],['EAST BANK',111,-79,-.07],['HARBOUR',-146,55,.075],['SOUTH END',-12,91,-.04],['ORCHARD',140,61,-.09]]){
  g.save();g.translate(x,z);g.rotate(a);g.font='bold 8.1px Georgia,serif'
  const letters=[...String(name)],step=7.2
  letters.forEach((c,i)=>{
   const t=i-(letters.length-1)/2
   g.lineWidth=2.7;g.strokeStyle='#e6cda6';g.strokeText(c,t*step,t*t*.115)
   g.fillStyle='#412e23';g.fillText(c,t*step,t*t*.115)
  })
  g.restore()
 }
 return mapPaper=canvas
}
function markMap(g,p,selected=false,size=3.2){
 const dark='#30241e',light='#f6e2bc',red='#992d21'
 const lead=['lead','witness','case','waypoint'].includes(p.kind)
 g.save();g.translate(p.x,p.z);g.scale(size,size)
 g.strokeStyle=light;g.lineWidth=.26;g.fillStyle=lead?red:p.kind==='partner'?'#335761':dark
 g.beginPath()
 if(lead){g.moveTo(0,-1.22);g.lineTo(1,0);g.lineTo(0,1.22);g.lineTo(-1,0);g.closePath()}
 else g.arc(0,0,1,0,Math.PI*2)
 g.fill();g.stroke()
 g.fillStyle=light;g.strokeStyle=light;g.lineWidth=.15
 if(p.kind==='venue'||p.kind==='home'){
  g.beginPath();g.moveTo(-.61,0);g.lineTo(0,-.54);g.lineTo(.61,0);g.fill()
  g.fillRect(-.42,-.02,.84,.46);g.fillStyle=dark;g.fillRect(-.11,.14,.22,.32)
 }else if(p.kind==='vehicle'){g.fillRect(-.54,-.19,1.08,.38)}
 else{g.beginPath();g.arc(0,0,.25,0,Math.PI*2);g.fill()}
 if(selected){g.strokeStyle=red;g.lineWidth=.18;g.beginPath();g.ellipse(0,0,1.72,1.49,-.44,0,6.7);g.stroke()}
 g.restore()
}
function atlasPins(pins,choice){
 const ranked=p=>p.id===choice?.id?0:({witness:1,lead:2,case:3,home:4,venue:5,vehicle:6,district:7}[p.kind]??8)
 const result=[]
 for(const p of [...pins].sort((a,b)=>ranked(a)-ranked(b))){
  if(result.some(q=>q.label===p.label||Math.hypot(p.x-q.x,p.z-q.z)<3.5))continue
  result.push(p)
 }
 return result
}
function mapLabels(g,pins,choice,player,partner,large){
 const busy=[...pins,player,partner,readWaypoint()].filter(Boolean).map(p=>[p.x-4,p.z-4,p.x+4,p.z+4])
 const hitBoxes=[]
 g.save();g.font=large?'bold 4.8px Georgia,serif':'bold 6.1px Georgia,serif';g.textAlign='center';g.textBaseline='middle'
 const priority=p=>p.id===choice?.id?0:['lead','witness','case'].includes(p.kind)?1:2
 const items=pins.filter(p=>priority(p)<2||large&&['venue','home'].includes(p.kind)).sort((a,b)=>priority(a)-priority(b))
 for(const p of items){
  const label=p.kind==='witness'?p.label.split(' · ')[0]:p.label
  const w=Math.min(100,g.measureText(label).width+7),h=10
  for(const [dx,dz] of [[0,-12],[0,12],[w/2+8,0],[-w/2-8,0],[-w/2-6,-17],[w/2+6,-17],[0,-29],[0,29],[-w/2-6,17],[w/2+6,17]]){
   const x=Math.max(-205+w/2,Math.min(205-w/2,p.x+dx)),z=p.z+dz
   const l=x-w/2,r=x+w/2,t=z-h/2,b=z+h/2
   if(t<-130||b>130||busy.some(([a,c,e,f])=>l<e+2&&r>a-2&&t<f+1&&b>c-1))continue
   busy.push([l,t,r,b]);hitBoxes.push({l,t,r,b,p})
   g.strokeStyle=priority(p)<2?'#872e23':'#513a29';g.lineWidth=.44
   g.beginPath();g.moveTo(p.x,p.z);g.lineTo(x,z);g.stroke()
   if(priority(p)===0){
    g.fillStyle='#34261f';g.fillRect(l,t,w,h);g.fillStyle='#fae4bc'
   }else{
    g.strokeStyle='#ead2ae';g.lineWidth=2.65;g.lineJoin='round'
    g.strokeText(label,x,z+.15,w-4)
    g.fillStyle=priority(p)===1?'#802619':'#35261d'
   }
   g.fillText(label,x,z+.15,w-4);break
  }
 }
 g.restore();return hitBoxes
}
const mapHits=new WeakMap()
function drawMap(canvas,d,pins,choice=null){
 const g=canvas.getContext('2d'),background=mapBackground(d),scale=canvas.width/416
 g.setTransform(1,0,0,1,0,0);g.drawImage(background,0,0,canvas.width,canvas.height)
 g.setTransform(scale,0,0,scale,canvas.width/2,canvas.height/2)
 const {player,partner,heading}=navState(d)
 const shown=atlasPins(pins,choice)
 mapHits.set(canvas,mapLabels(g,shown,choice,player,partner,canvas.classList.contains('enlarged')))
 for(const p of shown)markMap(g,p,choice?.id===p.id,['lead','case','witness'].includes(p.kind)?3.7:p.kind==='district'?1.65:3.25)
 const way=readWaypoint();if(way)markMap(g,{...way,kind:'waypoint'},true,4.8)
 if(!player)return
 if(partner)markMap(g,{...partner,kind:'partner'},false,3.5)
 if(player.inside)markMap(g,{...player,kind:'player'},false,3.9)
 else{
 g.save();g.translate(player.x,player.z);g.rotate(-heading);g.fillStyle='#fff8dc';g.strokeStyle='#152e34';g.lineWidth=.8
 g.beginPath();g.moveTo(0,4.6);g.lineTo(-3.2,-2.8);g.lineTo(0,-1.4);g.lineTo(3.2,-2.8);g.closePath();g.fill();g.stroke();g.restore()
 }
 if(choice&&!pins.some(p=>p.id===choice.id))markMap(g,{...choice,kind:'waypoint'},true,3.8)
 g.save();g.translate(189,-112);g.fillStyle='#ead3ac';g.strokeStyle='#3b2d23';g.lineWidth=.38
 g.beginPath();g.arc(0,0,12,0,Math.PI*2);g.fill();g.stroke()
 g.beginPath();g.arc(0,0,7,0,Math.PI*2);g.stroke()
 for(let i=0;i<8;i++){
  const r=i%2?5:8
  g.beginPath();g.moveTo(0,-r);g.lineTo(-1.45,0);g.lineTo(1.45,0);g.closePath();g.stroke()
  g.fillStyle='#3b2d23';g.beginPath();g.moveTo(0,-r);g.lineTo(-1.45,0);g.lineTo(0,0);g.fill()
  g.rotate(Math.PI/4)
 }
 g.font='bold 3.8px Georgia,serif';g.textAlign='center';g.textBaseline='middle'
 for(const [t,x,y] of [['N',0,-9.5],['S',0,9.5],['E',9.5,0],['W',-9.5,0]])g.fillText(t,x,y)
 g.restore()
}
function paintMiniMap(){
 if(!room||document.hidden)return
 if(panel.open){if(mode==='map')liveMap?.();return}
 const canvas=$('minimap-canvas');if(!canvas)return
 const d=mapData(),g=canvas.getContext('2d'),{player,partner,heading}=navState(d),background=mapBackground(d),w=canvas.width,h=canvas.height,span=72,scale=w/span
 if(!player)return
 g.setTransform(1,0,0,1,0,0);g.fillStyle='#e6cfa9';g.fillRect(0,0,w,h);g.save()
 g.beginPath();g.arc(w/2,h/2,w/2,0,Math.PI*2);g.clip()
 g.setTransform(scale,0,0,scale,w/2-player.x*scale,h/2-player.z*scale)
 g.drawImage(background,-MAP_HALF_X,-MAP_HALF_Z,416,264)
 for(const p of atlasPins(navigationPins(d,current()),null))if(Math.hypot(p.x-player.x,p.z-player.z)<span*.65&&p.kind!=='district')markMap(g,p,false,2)
 if(partner&&Math.hypot(partner.x-player.x,partner.z-player.z)<span*.65)markMap(g,{...partner,kind:'partner'},false,2.8)
 const way=readWaypoint()
 if(way){
 const dx=way.x-player.x,dz=way.z-player.z,dist=Math.hypot(dx,dz),f=dist>span*.42?span*.42/dist:1
 markMap(g,{kind:'waypoint',x:player.x+dx*f,z:player.z+dz*f},true,2.6)
 }
 g.restore();g.setTransform(1,0,0,1,0,0);g.save();g.translate(w/2,h/2)
 g.fillStyle='#fff8dc';g.strokeStyle='#152e34';g.lineWidth=1.8
 if(player.inside){g.beginPath();g.arc(0,0,6,0,Math.PI*2);g.fill();g.stroke()}
 else{g.rotate(-heading);g.beginPath();g.moveTo(0,10);g.lineTo(-7,-6);g.lineTo(0,-2);g.lineTo(7,-6);g.closePath();g.fill();g.stroke()}
 g.restore();g.fillStyle='#392b20';g.font='bold 17px Georgia,serif';g.textAlign='center';g.fillText('N',w/2,20)
 $('waypoint-label').textContent=way?(Math.hypot(way.x-player.x,way.z-player.z)<5?'Waypoint nearby':'Waypoint · '+way.label):player.inside?'Inside · marker at entrance':'Town map'
}
function map(){
 let d=mapData(),pins=navigationPins(d,current());let category='all',mapSig=''
 const currentWaypoint=readWaypoint()
 mapChoice=currentWaypoint?{...currentWaypoint,id:'waypoint-selection',kind:'point',detail:'Your waypoint'}:pins.find(p=>p.id?.startsWith('story-')||p.id?.startsWith('case-')&&p.kind==='lead')||pins.find(p=>p.kind==='lead'||p.kind==='witness')||pins[0]
 show('map','<small>Town survey · Sheet I</small><h2>Lantern Quay</h2><div class="map-layout"><section class="map-sheet"><div class="atlas-window"><canvas id="atlas" width="1248" height="792" aria-label="Town map; north is up. Choose a destination from the list for keyboard access."></canvas></div><div class="map-key"><button id="map-zoom">Zoom in</button><button id="map-career">Fish &amp; trade</button><span><i class="key-lead"></i> Case lead / witness</span><span><i class="key-venue"></i> Interior</span><span><i class="key-player"></i> You</span><span><i class="key-partner"></i> Partner</span></div><p id="map-location"></p></section><aside class="map-aside"><input type="search" id="town-search" aria-label="Search destinations" placeholder="Find a place or witness"><div id="map-filters" class="tools" aria-label="Map filters"></div><div id="dest" role="list"></div><section class="map-selected"><small>Selected destination</small><h3 id="map-choice"></h3><p id="map-detail"></p><div class="tools"><button id="map-waypoint">Set waypoint</button><button id="map-travel" class="hot">Fast travel</button></div><button id="map-clear">Clear waypoint</button></section></aside></div><p class="map-help">Zoom in for street-level names. Select a symbol or a name to travel, or mark a point for your compass.</p>')
 const atlas=$('atlas');atlas.style.cursor='crosshair'
 const search=$('town-search')
 search.oninput=()=>{mapChoice=visible()[0]||null;refresh()}
 $('map-career').onclick=()=>career.open()
 $('map-zoom').onclick=()=>{
  const large=atlas.classList.toggle('enlarged')
  refresh()
  $('map-zoom').textContent=large?'Fit town':'Zoom in'
  const frame=atlas.parentElement,center=mapChoice||navState(d).player
  if(large&&center){frame.scrollLeft=(center.x+208)*atlas.offsetWidth/416-frame.clientWidth/2;frame.scrollTop=(center.z+132)*atlas.offsetHeight/264-frame.clientHeight/2}
 }
 const visible=()=>pins.filter(p=>(p.label+' '+p.detail).toLowerCase().includes(search.value.trim().toLowerCase())).filter(p=>category==='all'||category==='leads'&&['lead','case','witness'].includes(p.kind)||category==='places'&&(p.publicVenue||['venue','district','home'].includes(p.kind))||category==='transport'&&p.kind==='vehicle')
 function refresh(){
 const list=visible();drawMap(atlas,d,list,mapChoice)
 $('map-choice').textContent=mapChoice?.label||'Select a destination'
 $('map-detail').textContent=mapChoice?.detail||''
 $('map-waypoint').disabled=!mapChoice;$('map-travel').disabled=!mapChoice
 $('map-clear').disabled=!readWaypoint()
 $('dest').replaceChildren()
 if(!list.length)$('dest').textContent='No matching destinations.'
 for(const p of list){const b=document.createElement('button');b.textContent=p.label;b.title=p.detail;b.className='map-destination'+(mapChoice?.id===p.id?' active':'');b.setAttribute('aria-pressed',String(mapChoice?.id===p.id));b.onclick=()=>{mapChoice=p;refresh()};$('dest').append(b)}
 for(const b of $('map-filters').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.category===category))
 }
 for(const [id,label] of [['all','All'],['leads','Case'],['places','Places'],['transport','Transport']]){
 const b=document.createElement('button');b.textContent=label;b.dataset.category=id;b.onclick=()=>{category=id;mapChoice=visible()[0]||null;refresh()};$('map-filters').append(b)}
 function locationLine(){
 const n=navState(d);$('map-location').textContent='You: '+(n.player.inside?'inside '+($('location').textContent||'building')+' (entrance marker)':'outdoors')+(n.partner?' · Partner '+(n.partner.inside?'inside a building (entrance marker)':'outdoors'):'')
 }
 liveMap=()=>{
 if(!atlas.isConnected)return
 const next=mapData(),nextPins=navigationPins(next,current()),sig=JSON.stringify([next.area,next.p.x,next.p.z,next.facing,next.partner,nextPins.map(p=>[p.id,p.x,p.z,p.detail])])
 if(sig===mapSig)return
 mapSig=sig;d=next
 const listChanged=JSON.stringify(pins)!==JSON.stringify(nextPins);pins=nextPins
 if(mapChoice)mapChoice=pins.find(p=>p.id===mapChoice.id)||mapChoice
 if(listChanged)refresh();else drawMap(atlas,d,visible(),mapChoice)
 locationLine()
 }
 locationLine()
 atlas.onclick=e=>{
 const rect=atlas.getBoundingClientRect(),x=clampMap((e.clientX-rect.left)*416/rect.width-208,208),z=clampMap((e.clientY-rect.top)*264/rect.height-132,132)
 const label=mapHits.get(atlas)?.find(b=>x>=b.l&&x<=b.r&&z>=b.t&&z<=b.b)
 if(label){mapChoice=label.p;refresh();return}
 const close=atlasPins(visible(),mapChoice).map(p=>({p,d:Math.hypot(p.x-x,p.z-z)})).sort((a,b)=>a.d-b.d)[0]
 mapChoice=close&&close.d<6?close.p:{id:'map-point',kind:'point',label:'Map point',detail:'Selected town coordinate',x,z};refresh()
 }
 atlas.onpointermove=e=>{
  const r=atlas.getBoundingClientRect(),x=(e.clientX-r.left)*416/r.width-208,z=(e.clientY-r.top)*264/r.height-132
  const p=mapHits.get(atlas)?.find(b=>x>=b.l&&x<=b.r&&z>=b.t&&z<=b.b)?.p||atlasPins(visible(),mapChoice).find(p=>Math.hypot(p.x-x,p.z-z)<4)
  atlas.title=p?.label||'';atlas.style.cursor=p?'pointer':'crosshair'
 }
 $('map-waypoint').onclick=()=>{if(mapChoice){setWaypoint(mapChoice);fx('pin');panel.close();tell('Waypoint set · '+mapChoice.label)}}
 $('map-clear').onclick=()=>{setWaypoint(null);refresh()}
 $('map-travel').onclick=()=>{if(mapChoice){const {x,z}=mapChoice;panel.close();const ok=travel(x,z);if(ok===false&&!mapData().ride)tell('No clear route to that point. Try a marked destination.')}}
 refresh()
}
$('map').onclick=map;$('minimap-open').onclick=map;$('deduce').onclick=deduce
$('radio').onclick=()=>{tune();tell('Lantern Quay FM · Tap Radio to toggle')}

function quit(){
 onlineTransport.reset()
 if(transportMode==='online'){onlineSeats.setMode('local');location.reload();return}
 if(room?.solo&&(room.pausedCases?.length||!(room.story?room.story.closed:room.pages.length===4&&current().answers))){
  const resumeId=room.originalCase??room.id
  sessionStorage['resume'+resumeId]=sessionStorage.quay
  writeCasePref('caseIndex',resumeId)
 }
 sessionStorage.removeItem('quay');onlineSeats.setMode('local');location.reload()
}
// Free field prompts use public scene information and already filed evidence.
const chapterPrompts={
 10:['Compare the catalogue with the painted horizon. Which detail could not exist in the catalogue year?',
 'Test the binder against warmth, then check which shop used the other ingredient.',
 'Draw the impression on tracing paper. Turn it over to see the shape of the original seal.',
 'Match the sail marking to the loan agreement. Which transaction would the marking prevent?'],
 11:['Compare the height of the coat with the tracks below it. What would leave those tracks?',
 'Trace the sound through a continuous material. Which shelter has that connection?',
 'Look at the outline in the second view, then check which equipment was signed out.',
 'Eliminate any entrance below the waterline. Which team can open what remains?'],
 12:['Write each word on its own line and compare the letters at the edges.',
 'Compare the delay and the accidental background noise. Would two independent calls share both?',
 'Translate each digit separately before looking for the matching dock sign.',
 'Follow the microphone serial number, then compare the inventories with the shapes in the dust.'],
 13:['Compare each dish at the two ends of the return trip. Where could the count change?', 'Use the midnight reading to correct the receipt before checking the lifts.', 'Make one column for the hole and one for the edge. A card must match both.', 'Separate the card owner from the person who touched the handle. Then sketch the shelf.'],
 14:['Match the accidental mark first. Then compare how each tool deposits ink.', 'Read the entire line from the other end. Include the numerals.', 'Count the distance between faults, then check what touched the other side.', 'Intersect the key colour with the tooth count. Which instructions were meant for Uma alone?']
}
function fieldPrompt(r){
 const a=r.pages.at(-1),s=r.story
 if(a.answers||s?.closed)return 'This investigation is complete. Open the resolution to see how the clues fit together.'
 if(s){
  const formed=new Set(s.conclusions.filter(c=>c.formed).map(c=>c.id))
  if(!formed.has('access-window'))return 'Find the limits of the incident in the medical brief or the two time records. Compare the register with both limits. Look for a matching entry and exit.'
  if(!formed.has('presence'))return 'A badge can change hands. Compare the register with its issue record, the corridor coverage review and one independent sighting.'
  if(!formed.has('motive'))return 'Pair the planned announcement with an independent financial record. Who stood to lose something?'
  return 'Read the three findings together. Choose a person, a reason and an explanation the records contradict.'
 }
 const tip=chapterPrompts[r.id]?.[r.pages.length-1]
 if(tip)return tip
 if(a.choices.some(c=>c.count>=6))return 'Start with clues that name a fixed position or two neighbors. Mark those pairs on the board before filling any gaps.'
 if(a.fields.some(f=>/role|lookout|caller|pilot|mimic/i.test(f)))return 'Separate what each witness saw from what they claimed to do. Rule out one impossible role for each person.'
 return 'Compare two independent clues against “'+a.fields[0]+'”. Try to disprove your first choice before you commit.'
}
function fieldLead(r){
 const s=r.story
 if(s){
  const formed=new Set(s.conclusions.filter(c=>c.formed).map(c=>c.id))
  const groups=!formed.has('access-window')?[['access_log'],['medical_brief','last_call','dispatch_record']]:
   !formed.has('presence')?[['badge_issue'],['office_audit'],['cleaner','lobby_frame']]:
   !formed.has('motive')?[['victim_draft'],['ledger_duplicate','account_query']]:[]
  const known=new Set(s.records.map(e=>e.id))
  for(const ids of groups){
   if(ids.length===3?(known.has(ids[0])||known.has(ids[1])&&known.has(ids[2])):ids.some(id=>known.has(id)))continue
   const e=s.resources.find(x=>ids.includes(x.id)&&!x.collected)
   if(e){const l=storyLocation(r,e.location);if(l)return {label:l.title,action:()=>storyGo(r,l.id)}}
  }
  if(groups.length)return {label:'Review connections',action:()=>openStorySection('Connections')}
  return null
 }
 const a=r.pages.at(-1)
 if(a.answers)return null
 const d=mapData(),p=navigationPins(d,a).filter(x=>x.kind==='lead').sort((a,b)=>Math.hypot(a.x-d.p.x,a.z-d.p.z)-Math.hypot(b.x-d.p.x,b.z-d.p.z))[0]
 return p?{label:'Mark '+p.label,action:()=>{setWaypoint(p);panel.close();tell(p.label+' marked on your map.')}}:null
}
function pocketHint(){
 const r=room,a=current(),s=r.story,lead=(a.answers||s?.closed)?null:fieldLead(r)
 const found=s?s.records.length:a.evidenceCount
 const marks=[
  ['First lead',found>0],
  ['Cross-check',s?s.conclusions.some(c=>c.formed):a.interviews.some(t=>t.challenged)||found>a.evidenceTarget],
  ['Solved',!!(s?.closed||a.answers)]
 ]
 const goal=marks[2][1]?'Review the proof in your journal.':!found?'File your first observation.':!marks[1][1]?(s?'Establish a connection between records.':'Verify a witness or collect one extra clue.'):'Submit a supported theory.'
 show('field-note','<small>Detective’s pocket guide</small><h2>'+escapeText(r.title)+'</h2><p class="field-role">'+escapeText(r.role)+'</p><p class="pencil-note">'+escapeText(fieldPrompt(r))+'</p><div class="tools"><button id="hint-journal">Open journal</button>'+(lead?'<button id="hint-lead" class="hot">'+escapeText(lead.label)+'</button>':'')+'</div><h3>Field stamps</h3><div class="stamp-row">'+marks.map(([label,earned])=>'<span class="field-stamp '+(earned?'earned':'')+'">'+(earned?'✓ ':'')+label+'</span>').join('')+'</div><p>'+escapeText(goal)+'</p><small>Free hint · no points spent</small>')
 $('hint-journal').onclick=()=>{if(r.story)openStorySection('Evidence');else{tab=1;query='';filter='Found';journal()}}
 if(lead)$('hint-lead').onclick=()=>{fx('stamp');lead.action()}
 fx('pencil')
}

function categoryOptions(select,cases){
 select.replaceChildren(...['All cases',...new Set(cases.map(c=>c.category))].map(name=>new Option(name,name)))
}
function filterCatalog(select,cases){
 const category=select.value
 return cases.filter(c=>category==='All cases'||category===c.category)
}
async function chooseInvestigation(){
 const origin=room
 const {cases}=await localAction({type:'menu'})
 if(!room||room.code!==origin.code||room.caseEpoch!==origin.caseEpoch||!panel.open||mode!=='exit')return
 show('exit','<small>Case library</small><h2>Change investigation</h2><p id="switchHelp"></p><label>Category <select id="switchKind"></select></label><div id="caseShelf"></div><button id="switchBack">Back to menu</button>')
 
 $('switchHelp').textContent='Progress is saved per case. Either detective can switch the investigation for the room.'
 const kind=$('switchKind')
 categoryOptions(kind,cases)
 kind.onchange=()=>{
  fx('paper')
  const shelf=$('caseShelf')
  shelf.replaceChildren()
  for(const c of filterCatalog(kind,cases)){
   const card=document.createElement('button'),active=c.id===origin.id
   const label=document.createElement('small'),name=document.createElement('strong'),hook=document.createElement('span')
   label.textContent=c.category+' · '+(active?'Playing':origin.pausedCases?.includes(c.id)?'Resume':'New')
   name.textContent=c.title;hook.textContent=c.hook
   card.disabled=active;card.append(label,name,hook)
   card.onclick=()=>{if(room.caseEpoch===origin.caseEpoch)void send('switch-case',{id:c.id,caseEpoch:origin.caseEpoch||0})}
   shelf.append(card)
  }
 }
 kind.onchange()
 $('switchBack').onclick=()=>$('leave').click()
}

$('leave').onclick=()=>{
 show('exit','<h2>Case menu</h2><p>Resume the investigation, adjust the interface, or return to the quay.</p><div class="case-menu-actions"><button id="menu-resume" class="hot">Resume investigation</button><button id="menu-camera">'+cameraLabel()+' · C</button><button class="hot" id="menu-career">Town life · Fish &amp; trade</button><button id="kit">Field kit · Camera &amp; flashlight</button><button id="menu-break">The Breakwater files</button><button id="menu-watch">Night Watch</button><button id="menu-cases">Change investigation</button><button id="menu-hint">Free field hint</button><button id="menu-invite" hidden></button><button id="menu-sound"></button><button id="menu-light">Lighting</button><button id="menu-radio">Toggle radio</button><button id="menu-zoom">Change zoom</button><button id="menu-settings">Accessibility &amp; help</button><button id="menu-replay">Replay first-room guide</button><button id="menu-leave">Return to cases</button></div>')
 for(const action of ['radio','zoom'])$('menu-'+action).onclick=()=>{panel.close();$(action).click()}
 if(mapData().ride){
  const horn=document.createElement('button');horn.textContent='Sound horn · H'
  horn.onclick=()=>{panel.close();fx('horn')}
  $('menu-radio').after(horn)
 }
 listenButton($('page').querySelector('.case-menu-actions'),'Radio briefing','Lantern Quay dispatch. '+room.title+'. '+$('objective').textContent+'. '+$('clock').textContent)
 $('menu-camera').onclick=()=>{panel.close();switchView();if(firstPerson())tell('Drag to look around · C or Menu to switch back')}
 $('menu-career').onclick=()=>career.open()
 $('kit').onclick=fieldTools
 $('menu-break').onclick=()=>nightWatch.open('Breakwater')
 $('menu-watch').onclick=()=>nightWatch.open()
 $('menu-cases').onclick=chooseInvestigation
 $('menu-hint').onclick=pocketHint
 $('menu-light').onclick=()=>$('light').click()
 $('menu-sound').textContent=$('sound').title
 $('menu-sound').onclick=()=>{$('sound').click();$('menu-sound').textContent=$('sound').title}
 if(!room.solo){
  $('menu-invite').hidden=false
  $('menu-invite').textContent='Copy room code · '+room.code
  $('menu-invite').onclick=()=>$('code').click()
 }
 $('menu-resume').onclick=()=>panel.close();$('menu-settings').onclick=settings;$('menu-replay').onclick=replayHelp
 $('menu-leave').onclick=()=>{show('exit','<h2>Return to the quay?</h2><p>'+(transportMode==='online'?'Your online room stays on the server while active. Resume online to return with this tab’s saved seat key.':'Your solo case, journal and town progress are saved in this browser.')+'</p><button id="cancel-leave">Stay in case</button> <button id="quit">Leave case</button>');$('quit').onclick=quit;$('cancel-leave').onclick=()=>$('leave').click()}
}
$('code').onclick=async()=>{if(!room||room.solo)return;try{await navigator.clipboard.writeText(room.code);tell('Room code copied')}catch{tell('Room code '+room.code)}}
function submitPending(prepared,recover){
 if(room||busy)return false
 if(!prepared.ok){
  if(prepared.expired&&recover){show('join','<h2>Recover pending room?</h2><p>'+escapeText(prepared.message)+'</p><button id="recover-room" class="hot">Recover pending request</button><button id="cancel-recover">Cancel</button>');$('recover-room').onclick=()=>submitPending(recover(),null);$('cancel-recover').onclick=()=>panel.close()}
  else tell(prepared.message);return false
 }
 if(!activateTransport('online'))return false
 const {type,...props}=prepared.request;return send(type,props)
}
$('join').onclick=()=>{
 show('join','<h2>Join an online partner</h2><p>Use your partner’s six-character room code. Existing seats need their original saved key.</p><form id="pair"><label>Room code<input required maxlength="6" minlength="6" name="code" autocomplete="off"></label><button>Join online</button></form>')
 $('pair').onsubmit=async e=>{e.preventDefault();const code=String($('pair').elements.code.value).trim().toUpperCase();if(room||busy)return;const prepared=pendingClaims.prepareJoin(code);await submitPending(prepared,()=>pendingClaims.recoverJoin(code))}
}
;['mira','arjun'].forEach((id,i)=>$(id).onclick=()=>{avatar=i;$('mira').classList.toggle('chosen',!i);$('arjun').classList.toggle('chosen',!!i)})
$('watch-start').onclick=async()=>{
 if(room||busy)return
 await $('solo').onclick()
 if(room)nightWatch.open()
}
$('solo').onclick=async()=>{
 if(!activateTransport('local'))return
 const k='resume'+$('cases').selectedIndex,raw=sessionStorage[k],v=safeResume(raw)
 if(v){if(await send('join',v))sessionStorage.removeItem(k);return}
 if(raw){storageNotice('This saved case pointer is damaged. It was not erased.');return}
 if($('cases').length&&unlocked($('cases').selectedIndex))await send('create',{id:$('cases').selectedIndex,avatar,solo:true})
}
$('host').onclick=async()=>{if(room||busy||!unlocked($('cases').selectedIndex))return;const id=$('cases').selectedIndex,seatAvatar=avatar;const prepared=pendingClaims.prepareCreate(id,seatAvatar);await submitPending(prepared,()=>pendingClaims.recoverCreate(id,seatAvatar))}
$('resume-online').onclick=async()=>{const pointer=onlinePointer();if(pointer&&activateTransport('online'))await send('join',pointer)}
$('recover-online').onclick=()=>{if(room||busy)return;const last=pendingClaims.lastPendingScope();if(!last){tell('No recoverable pending online request in this browser.');return}const target=last.type==='join'?'Join room '+last.code:'Host '+($('cases')?.options?.[last.id]?.textContent||'case '+(last.id+1))+' as '+(last.avatar?'Century':'Punno');show('join','<h2>Recover a pending online request</h2><p>'+escapeText(target)+'. Recover only your own unfinished request.</p><button id="recover-last" class="hot">Recover this request</button><button id="cancel-recover">Cancel</button>');$('recover-last').onclick=()=>submitPending(pendingClaims.restoreLastPending(),null);$('cancel-recover').onclick=()=>panel.close()}
function setLobbyBusy(flag){$('recover-online').hidden=!pendingClaims.lastPendingScope();if(room)return;for(const id of ['solo','host','join','resume-online','recover-online']){const b=$(id);if(b)b.disabled=!!flag||(['solo','host'].includes(id)&&!unlocked($('cases').selectedIndex))}const f=$('pair');if(f){const b=f.querySelector('button');if(b)b.disabled=!!flag}}
function recoverInitialOnlineMenu(){if(room||transportMode!=='online')return;setTimeout(()=>{if(!room&&!busy)void send('menu')},0)}
async function send(type,props={},rawResponse=false){
 const examineOrigin=type==='murder-examine'?room:null
 const silent=['sync','walk'].includes(type)||type==='watch'&&props.op==='track'
 if(!silent&&busy)return rawResponse?{type:'error',message:'Wait for current action'}:false
 const msg={type,index:(room?.pages.length||0)-1,...room&&{code:room.code,key:room.key,...(room.caseEpoch?{caseEpoch:room.caseEpoch}:{}),version:room.version},...props}
 if(room?.watchRev&&['sync','walk'].includes(type))msg.watchRev=room.watchRev
 if(room?.fieldRev&&['sync','walk'].includes(type)){msg.fieldRev=room.fieldRev;msg.caseEpoch=room.caseEpoch||0}
 if(transportMode==='online'&&type==='walk'){if(room)onlineTransport.queueWalk({...msg,moveSeq:++moveSeq});return true}
 if(transportMode==='online'&&['vehicle-enter','vehicle-exit'].includes(type)){onlineTransport.reset();msg.moveSeq=++moveSeq}
 if(!silent){busy=true;setLobbyBusy(true)}
 const actualMode=transportMode
 try{
 const payload=type==='menu'||actualMode==='local'?await localAction(msg):await onlineTransport.request(msg)
 if(actualMode!==transportMode)return rawResponse?{type:'error',message:'Game mode changed'}:false
 if(actualMode==='online'&&type!=='menu'){if(payload.type!=='error')connection(true);else if(type==='sync')connectionRejected()}
 const claimRequest=actualMode==='online'&&(type==='create'&&msg.createClaim||type==='join'&&msg.joinClaim)
 if(claimRequest&&payload.type==='room'){const confirmed=pendingClaims.confirm(msg,payload,pointer=>onlineSeats.save(pointer));if(!confirmed.ok){tell(confirmed.message);return rawResponse?{type:'error',message:confirmed.message}:false}}
 const accepted=type==='note'?confirmedNoteReceipt(payload,props.noteId):payload.type!=='error';receive(payload,!!claimRequest);if(actualMode==='online'&&accepted&&!silent)notifyPartner();if(examineOrigin&&accepted)openStoryInspection(examineOrigin,payload,props.recordId);return rawResponse?payload:accepted
 }catch{if(actualMode==='online'){connection(false);recoverInitialOnlineMenu()}if(!silent){pending=null;const message=actualMode==='online'?'Online connection interrupted. Your local saves are intact. Retry or resume online.':'Local action could not be saved. Please retry.';tell(message);if(panel.open)$('error').textContent=message}return rawResponse?{type:'error',message:'Connection interrupted'}:false}
 finally{if(!silent){busy=false;setLobbyBusy(false)}}
}
async function pollOnline(){
 const delay=onlineFailed?3600:room?.online?1100:2600
 if(transportMode==='online'&&room&&!room.solo&&!document.hidden&&!busy&&!pollBusy&&!onlineUnavailable&&navigator.onLine!==false){pollBusy=true;paintRoomConnection();try{await send('sync')}finally{pollBusy=false;paintRoomConnection()}}
 setTimeout(pollOnline,delay)
}
function objective(r){
 if(r.story){
 const text=!r.story.records.length?'Investigate Nera’s death at the cinema.':storyNext(r);$('objective').textContent=text;$('objective').title=text+' · Open case file';$('objective').setAttribute('aria-label',text+' · Open case file')
 $('caseprogress').textContent=r.story.records.length+' filed · '+r.story.accusation.requiredProof.filter(id=>r.story.conclusions.some(c=>c.id===id&&c.formed)).length+'/'+r.story.accusation.requiredProof.length+' required findings'
 $('objective').onclick=()=>openStorySection('Case');return
 }
 const a=r.pages.at(-1),lead=a.leadsLeft
 const text=a.answers?(r.pages.length===4?'Case resolved · read your proof':r.ready[r.seat]?'Theory confirmed · waiting for partner':'Theory confirmed · next act'):
 lead?'Investigate the known case locations':!r.solo&&!r.online?'Invite your partner':'Enough evidence · build your theory'
 if($('objective').textContent!==text)$('objective').textContent=text
 $('objective').title='Open case brief: '+text
 $('objective').setAttribute('aria-label',text+' · Open case brief')
 const progress=evidenceLabel(r,a)+(r.solo||r.online?'':' · Invite partner')
 if($('caseprogress').textContent!==progress)$('caseprogress').textContent=progress
 $('objective').onclick=()=>{tab=0;query='';filter='All';journal()}
}
function readCasePref(key){try{return localStorage[key]}catch{return undefined}}
function writeCasePref(key,value){try{localStorage[key]=value}catch{}}
function receive(r,freshClaim=false){
 if(r.type==='menu'){
 const list=$('cases')
 storyMenuIndex=r.cases.findIndex(c=>c.id===9||c.title==='The Light Left On')
 list.replaceChildren(...r.cases.map(c=>new Option(c.title,String(c.id))))
 const category=$('category')
 categoryOptions(category,r.cases)
 const picker=$('catalog'),items=$('catalog-items')
 $('catalog-close').onclick=()=>picker.close()
 picker.onclick=e=>{if(e.target===picker)picker.close()}
 function browse(byKind){
  const control=byKind?category:list
  $('catalog-title').textContent=byKind?'Case category':'Choose case'
  items.replaceChildren()
  for(const option of control.options){
   if(option.disabled)continue
   const row=document.createElement('button')
   const label=document.createElement('strong')
   label.textContent=option.text
   row.append(label)
   const detail=document.createElement('small')
   detail.textContent=byKind?(option.value==='All cases'?r.cases:r.cases.filter(c=>c.category===option.value)).length+' files':r.cases[option.index].category
   if(option.selected){row.setAttribute('aria-current','true');detail.textContent+=' · Selected'}
   row.append(detail)
   row.onclick=()=>{control.selectedIndex=option.index;picker.close();control.onchange();if(!byKind)fx('paper')}
   items.append(row)
  }
  picker.showModal()
  const currentRow=items.querySelector('[aria-current]')
  currentRow?.focus({preventScroll:true})
  currentRow?.scrollIntoView({block:'center'})
  fx('paper')
 }
 $('pick-case').disabled=false
 $('pick-case').onclick=()=>browse(false)
 $('pick-kind').onclick=()=>browse(true)
 category.onchange=()=>{
  fx('paper')
  const allowed=filterCatalog(category,r.cases).map(c=>c.id)
  for(const option of list.options)option.hidden=option.disabled=!allowed.includes(Number(option.value))
  if(!allowed.includes(list.selectedIndex))list.selectedIndex=allowed[0]
  list.onchange()
 }
 list.onchange=()=>{
 const i=list.selectedIndex
 $('pick-kind').textContent=category.value
 $('pick-case').setAttribute('aria-label','Choose case, currently '+r.cases[i].title)
 $('pitch').textContent=r.cases[i].hook
 $('number').textContent=r.cases[i].category+' · '+(i+1)+' / '+r.cases.length+(readCasePref('solved'+i)?' · Closed':'')
 $('title').textContent=r.cases[i].title
 $('host').disabled=$('solo').disabled=!unlocked(i);$('resume-online').hidden=!onlinePointer()
 if(unlocked(i))$('solo').lastChild.textContent=sessionStorage['resume'+i]?'Resume':'Play solo'
 writeCasePref('caseIndex',i)
 }
 const savedIndex=Number(readCasePref('caseIndex'))
 const resumeSaved=Number.isInteger(savedIndex)&&unlocked(savedIndex)&&sessionStorage['resume'+savedIndex]
 list.selectedIndex=resumeSaved?savedIndex:storyMenuIndex>=0?storyMenuIndex:0
 for(const [id,step] of [['back',-1],['forward',1]] as const)$(id).onclick=()=>{const ids=filterCatalog(category,r.cases).map(c=>c.id);list.selectedIndex=ids[(ids.indexOf(list.selectedIndex)+step+ids.length)%ids.length];list.onchange();fx('paper')}
 list.onchange();return
 }
 if(r.type==='error'){
 pending=null
 if(panel.open)$('error').textContent=r.message
 else tell(r.message)
 if(!room&&activePointer()){storageNotice('Cannot resume the saved case. The saved data is unchanged.');setTimeout(()=>send('menu'),50)}
 return
 }
 if(r.type==='room'&&transportMode==='online'&&Number.isInteger(r.moveSeq))moveSeq=Math.max(moveSeq,r.moveSeq)
 if(r.type==='room'&&room&&r.code===room.code&&r.seat===room.seat&&r.version===room.version&&r.movementReceipt?.accepted===false&&r.movementReceipt.seq>=(room.movementReceipt?.seq??-1)){update(r);return}
 if(r.type!=='room'||room&&r.version<=room.version)return
 const switched=room&&(room.id!==r.id||room.caseEpoch!==r.caseEpoch)
 if(switched){
  panel.close();pending=null;draftAct=-1;draft=[];boardIndex=0;chosen='';tab=0;query='';filter='All';storyScope='';storyVoteDraft={};storyRecordSelection=[]
  writeCasePref('caseIndex',r.id)
 }
 const old=room,prev=old&&current(),wasResume=!old&&!freshClaim&&!!activePointer()
 if(!switched&&old&&r.fieldRev&&old.fieldRev===r.fieldRev&&!r.field)r.field=old.field
 const fieldChanged=!r.solo&&r.story&&(!old||switched||old.fieldRev!==r.fieldRev)
 const boardChanged=!r.solo&&JSON.stringify(old?.board)!==JSON.stringify(r.board)
 if(switched||!old)threadStart=''
 if(old&&r.watchRev&&old.watchRev===r.watchRev&&!r.watch)r.watch=old.watch
 room=r
 if(boardChanged&&mode==='pinboard'&&panel.open)pinboard()
 if(fieldChanged){mergeDesk(r);$('bench')?.refresh?.()}
 if((switched||!old)&&r.story&&!r.solo)void flushDesk()
 bindRoomText(r);update(r);career.update(r);nightWatch.update(r);extra=Number(sessionStorage["bonus"+room.code]||0);points()
 const a=current(),n=a.spots.filter(s=>s.found).length
 if((!old||switched)&&r.title==='Dead Air'&&r.pages.length===1)fx('ring')
 if(!old){
 if(transportMode==='online')setupCall(r)
 $('sound').classList.add('active')
 if(transportMode==='online'){saveOnlinePointer(r);$('online-state').hidden=false;connection(true)}else{sessionStorage.quay=JSON.stringify({key:r.key,code:r.code});onlineSeats.setMode('local');$('online-state').hidden=true}
 document.body.className='playing';panel.close()
 $('code').hidden=r.solo;$('code').textContent='Room '+r.code
 tutorialStart(r,false,wasResume)
 }
 $('meta').textContent=r.title+(r.story?' · Murder investigation':' · '+r.pages.length+'/4')
 $('field-role').textContent=r.solo?'Solo detective':r.role
 $('field-role').title=r.role
 $('counts').textContent=(r.avatar?'Century':'Punno')+' · '+r.role+(r.solo?'':!r.online?' · Waiting for partner':r.partner?' · Partner last seen '+(r.partner[0]>=0?(r.partner[0]===3?'at Home':'in '+(r.story?.locations.find(l=>l.area===r.partner[0])?.title||venues[r.partner[0]-4]?.name||(r.story?'a building':place(r.id,r.partner[0]*4))).split(' · ')[0]):'outside'):' · Partner position unknown')
 paintRoomConnection()
 objective(r)
 $('objective').textContent=$('objective').textContent.split(' · ')[0]
 $('journal').title=$('caseprogress').textContent+' · '+$('score').textContent
 if(switched){
  fx('stamp');tell('Now investigating · '+r.title)
  if(r.story)openStorySection(r.story.closed?'Resolution':'Case')
  else journal()
  return
 }
 if(r.story){
 if(r.story.closed&&!old?.story?.closed){writeCasePref('solved'+r.id,'1');if(old)fx('solve');openStorySection('Resolution')}
 else if(!old){if(!wasResume)openStorySection('Case');tell('Follow your case file to the secured crime scene.')}
 else if(mode==='journal'&&panel.open&&((fieldChanged&&storySection==='Evidence')||(boardChanged&&['Evidence','Connections'].includes(storySection))||JSON.stringify(r.story)!==JSON.stringify(old.story)||JSON.stringify(r.notes)!==JSON.stringify(old.notes)||r.online!==old.online)){
 // Note-only updates preserve the user's current input; story changes rebuild the visible file from actual records.
 if(storySection==='Notes'&&JSON.stringify(r.story)===JSON.stringify(old.story))notes()
 else murderJournal()
 }
 return
 }
 if(!old||old.pages.length!==r.pages.length){
 panel.close();tell(a.name+' · Search ◆ locations or use Map to explore.')
 if(!wasResume&&!a.answers){tab=0;query='';filter='All';journal()}
 }
 if(pending!==null){
 const s=a.spots.find(s=>s.id===pending)
 if(s?.found){pending=null;fx('find');inspect(s.id,s)}
 }
 if(a.answers&&!prev?.answers){if(old)fx('solve');if(r.pages.length===4)writeCasePref('solved'+r.id,'1');result()}
 else if(old&&panel.open&&panel.classList.contains('case-desk')&&(a.leadsLeft!==prev?.leadsLeft||old.online!==r.online))deduce()
 else if(old&&mode==='journal'&&panel.open){
 if(boardChanged||a.hints.length!==prev?.hints.length||old.ready.join()!==r.ready.join()||a.evidenceCount!==prev.evidenceCount||old.online!==r.online||a.spots.filter(s=>s.found).length!==prev.spots.filter(s=>s.found).length||JSON.stringify(a.interviews)!==JSON.stringify(prev.interviews)||JSON.stringify(a.corroborated)!==JSON.stringify(prev.corroborated)){const y=panel.scrollTop;journal();panel.scrollTop=y}
 else if(old.notes.length!==r.notes.length||old.notes.at(-1)!==r.notes.at(-1))notes()
 }
}
function inspect(id,s){
 if(s&&!s.found){pending=id;send('find',{spot:id});return}
 const junk=['A tax return for a cat named Chairman Meow.','A cricket commentary from last summer.','Three left shoes and a very small umbrella.','A bookmark halfway through How to Finish Things.']
 show('speech','<small>'+(s?'Evidence filed':'Nothing relevant')+'</small><h2>'+place(room.id,id)+'</h2>'+(s?s.lines.map(l=>'<p>'+l+'</p>').join(''):'<p>'+junk[id%4]+'</p>')+'<button id="resume">Keep searching</button> <button id="read" class="hot">Journal</button>')
 $('resume').onclick=()=>panel.close();$('read').onclick=()=>{tab=1;query='';filter='Found';journal()}
}
const catalog=venues.flatMap(v=>v.items.map((name,i)=>({v,i,name,id:v.id+'-'+i,k:i<3?0:i<6?1:i<8?2:3})))
const collected=id=>localStorage['quay.find.'+id]==='1'
function visit(kind,r){
 const v=r.v||r
 const schedule=hoursFor(v)
 if(kind==='shelf'&&!schedule.open){
  const opts=[['Talk to the duty clerk',()=>visit('host',v)]]
  if(room.solo)opts.unshift(['Wait for opening',()=>{waitUntil(Number(schedule.label.match(/\d+/)[0]));visit(kind,r)}])
  return speech(v.name+' · Closed',schedule.label+'. The public collection is locked. Case evidence and interviews remain available.',opts)
 }
 if(kind==='host'){
 const options=[['Browse collection',()=>{tab=3;query=v.name;journal()}],['Ask for a lead',()=>{const clue=current().spots.find(s=>!s.found);talk(v.host,clue?'I did not see the whole incident. Search the known case locations, then compare independent accounts.':'You’ve searched your locations. Ready to compare notes?',[['Deduce',deduce]])}]]
 for(const t of (current().interviews||[]).filter(t=>t.active&&t.venue===v.id))options.unshift([t.challenged?'Review · '+t.title:(t.heard?'Continue interview · ':'Interview · ')+t.title,()=>openInterview(t.id)])
 if(v.id===14)options.unshift(['Coffee and toast',()=>{panel.close();posture('coffee');life('Read')}])
 if(v.id===6)options.unshift(['Repair windshield',()=>{repair();fx('repair');talk(v.host,'New windshield fitted. You’re good to go.')}])
 if(v.id===8)options.unshift(['Play broadcast',()=>tune()])
 talk(v.host+' · '+v.name,schedule.label+' · '+v.story,options);return
 }
 const items=catalog.filter(c=>c.v===v&&c.k===r.k)
 speech(v.name+' · '+v.stations[r.k],'Select a find to record it in your journal. '+items.filter(c=>collected(c.id)).length+' of '+items.length+' recorded.',items.map(c=>[(collected(c.id)?'✓ ':'+ ')+c.name,()=>{
 if(!collected(c.id)){localStorage['quay.find.'+c.id]='1';extra+=5;sessionStorage['bonus'+room.code]=extra;points();fx('find')}
 visit(kind,r)
 }]).concat([['Open collection',()=>{tab=3;query=v.name;journal()}]]))
}
let tab=0,query='',filter='All',chosen='',boardIndex=0
const escapeText=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
// Room messages are global across acts. Keep one draft per actual room/seat
// instead of losing an unsent previous-act draft on an automatic act change.
// An ID belongs to exactly one text version; retries reuse it until confirmed.
const noteDraftMemory=new Map()
const noteDraftKey=r=>'note-draft:'+r.code+':'+r.seat+caseSuffix(r)
const noteIdPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/
function storeNoteDraft(r,draft){
 const key=noteDraftKey(r);noteDraftMemory.set(key,{...draft})
 try{sessionStorage[key]=JSON.stringify(draft)}catch{}
}
function readNoteDraft(r){
 const key=noteDraftKey(r)
 if(noteDraftMemory.has(key))return {...noteDraftMemory.get(key)}
 try{
 const raw=sessionStorage[key]
 if(raw!=null){
 const item=JSON.parse(raw)
 if(item&&typeof item.text==='string'&&item.text.length<=500&&(!item.id||typeof item.id==='string'&&noteIdPattern.test(item.id))){
 const valid={text:item.text,id:item.id||null,legacy:[1,2,3,4].some(n=>item.legacy==='book'+r.code+'-'+n+'draft')?item.legacy:null};noteDraftMemory.set(key,valid);return {...valid}
 }
 }
 // Recover the most recent previous per-act draft only if no global draft
 // has been established. Don't destroy older data or infer a sent status.
 const ownerKey='note-legacy-seat:'+r.code,legacySeat=sessionStorage[ownerKey]
 if(!caseSuffix(r)&&(legacySeat==null||legacySeat===String(r.seat))){
 for(let act=r.pages.length;act>=1;act--){
 const legacy='book'+r.code+'-'+act+'draft',text=sessionStorage[legacy]
 if(typeof text==='string'&&text.trim()){
 // The old tab draft had no seat field. Claim it once for the
 // currently restored seat, never import it into another seat.
 sessionStorage[ownerKey]=String(r.seat)
 const item={text:text.slice(0,500),id:null,legacy};storeNoteDraft(r,item);return {...item}
 }
 }
 }
 }catch{}
 const empty={text:'',id:null,legacy:null};storeNoteDraft(r,empty);return {...empty}
}
function editNoteDraft(r,text){
 const before=readNoteDraft(r),next=String(text).slice(0,500)
 if(before.text===next)return before
 const item={text:next,id:null,legacy:before.legacy};storeNoteDraft(r,item);return {...item}
}
function prepareNoteDraft(r,text){
 const item=editNoteDraft(r,text)
 if(!item.text.trim())return null
 if(!item.id){item.id=crypto.randomUUID();storeNoteDraft(r,item)}
 return {...item}
}
function confirmedNoteReceipt(payload,id){
 return typeof id==='string'&&noteIdPattern.test(id)&&payload?.type==='room'&&payload.noteReceipt?.id===id&&payload.noteReceipt.accepted===true
}
function clearConfirmedNote(r,sent){
 const now=readNoteDraft(r)
 if(now.id!==sent.id||now.text!==sent.text)return false
 const legacy=now.legacy
 if(legacy)try{if(sessionStorage[legacy]===sent.text)sessionStorage.removeItem(legacy)}catch{}
 storeNoteDraft(r,{text:'',id:null,legacy:null})
 return true
}
function notes(){if($('messages'))$('messages').textContent=room.notes.join('\n')||'No team messages yet.'}
// Story UI consumes only the current authenticated projection. No case JSON,
// answer key, unfiled inspection text, or another seat's private draft.
let storyMenuIndex=-1,storySection='Case',storyScope='',storyQuery='',storySelectedConclusion='',storyRecordSelection=[],storyVoteDraft={},storyReconstruction=null
const storyKey=r=>'quay.story-ui:'+r.code+':'+r.seat+':'+r.story.version
const storySame=r=>room?.code===r.code&&room?.seat===r.seat&&room?.caseEpoch===r.caseEpoch&&room?.story?.version===r.story.version
const storyLocation=(r,id)=>r.story.locations.find(l=>l.id===id)
function storyDestination(r,l){
 if(!l)return null
 const v=venues.find(v=>v.id===(l.parentArea??l.area))
 return v?{id:'story-'+l.id,kind:'lead',label:l.title,detail:l.accessVia?'Enter via '+l.accessVia:'Public venue · '+v.name,x:v.x,z:v.z+4.26}:null
}
function storyGo(r,id){
 if(!storySame(r))return
 const l=storyLocation(r,id),d=storyDestination(r,l)
 if(!d){tell('No verified entrance for this location.');return}
 if(mapData().area===l.area){panel.close();tell('You are already at '+l.title+'. Examine the scene.');return}
 // Never teleport to a fictitious standalone office: a child room is
 // reached through its real parent venue and its actual interior door.
 if(mapData().area===l.parentArea){panel.close();tell('Find the '+l.title+' entrance in '+l.accessVia+'.');return}
 setWaypoint(d);panel.close()
 if(travel(d.x,d.z)===false)tell('Entrance is blocked. Follow the marked waypoint.')
 else tell(l.accessVia?'Enter '+l.accessVia+', then find '+l.title+'.':'Enter '+l.title+' to investigate.')
}
const storyCommon=r=>r.story.records.filter(e=>r.solo||e.shared===true)
function storyPlan(r){
 const s=r.story,formed=new Set(s.conclusions.filter(c=>c.formed).map(c=>c.id))
 if(s.closed)return {section:'Resolution',label:'Case closed · review the evidence',action:'Read resolution'}
 if(s.accusation.requiredProof.every(id=>formed.has(id)))return {section:'Accuse',label:'Review the findings · submit your accusation',action:'Prepare accusation'}
 const pending=s.resources.find(e=>!e.collected)
 if(!r.solo&&!r.online&&!pending)return {section:'Case',label:'Invite your partner to open their case file',action:'Copy room code'}
 if(!r.solo&&s.records.some(e=>e.seat===r.seat&&!e.shared))return {section:'Evidence',label:'Share your filed records with your partner',action:'Share recorded evidence'}
 // Never make optional unfiled sources mandatory. Once any real records can
 // be compared, offer the case board as an alternative to further exploration.
 if(storyCommon(r).length>=2&&s.conclusions.some(c=>!c.formed&&!(c.requires||[]).some(id=>!formed.has(id))))return {section:'Connections',label:'Compare your records · test a connection',action:'Build connections',explore:!!pending}
 if(pending)return {section:'Places',label:'Explore the known investigation locations',action:'Review known locations',explore:true}
 return {section:'Connections',label:'Reconstruct the interval · connect the evidence',action:'Build connections'}
}
const storyNext=r=>storyPlan(r).label
function storyTime(value){
 if(!Number.isFinite(value)||value<=0)return 'Time not recorded'
 const d=new Date(value);return Number.isNaN(d.valueOf())?'Time not recorded':d.toLocaleString(undefined,{dateStyle:'short',timeStyle:'short'})
}
function readStoryUi(r){
 let state={pins:[],checked:[],pad:''}
 try{const saved=JSON.parse(sessionStorage[storyKey(r)]||'null')
 if(saved)state={pins:Array.isArray(saved.pins)?saved.pins:[],checked:Array.isArray(saved.checked)?saved.checked:[],pad:typeof saved.pad==='string'?saved.pad.slice(0,10000):''}
 }catch{}
 const known=new Set(r.story.records.map(e=>e.id))
 state.pins=[...new Set(state.pins.filter(id=>known.has(id)))];state.checked=[...new Set(state.checked.filter(id=>known.has(id)))]
 return state
}
function openStorySection(section){if(storyScope!==storyKey(room)){storyScope=storyKey(room);storySelectedConclusion='';storyRecordSelection=[];storyVoteDraft={...room.story.ownVote}}storySection=section;storyQuery='';murderJournal()}
async function openStoryReconstruction(r,c){
 if(!storySame(r)||c.tool!=='access-timeline'||r.story.closed)return
 speech('Access register · Light table','Use the acquired time records and door strip to reconstruct the access interval. The table records only a confirmed observation.',[['Back to connections',()=>openStorySection('Connections')]])
 panel.classList.add('deduction','inspection')
 const host=document.createElement('section');host.id='reconstruction-workspace';host.className='artifact-workspace reconstruction-workspace';$('responses').before(host)
 host.textContent='Opening the evidence table…'
 try{
 const {mountFromMurderRoom}=await import('./case-adapter.mjs')
 if(!storySame(r)||!host.isConnected||!panel.open)return
 storyReconstruction=mountFromMurderRoom(host,room,async req=>{
 if(!storySame(r)||!host.isConnected||!panel.open||req.type!=='murder-reconstruct')return null
 const {type,...props}=req
 return await send(type,props,true)
 })
 }catch{if(host.isConnected)host.textContent='The evidence table could not open. Return to Connections and retry.'}
}
// World-originated examine receipts open only this actor's actual authored
// source. The case file never opens an unfiled inspection remotely.
function storyInspectionFromReceipt(origin,payload,id){
 if(!origin?.story||!payload?.story||payload.type!=='room'||!storySame(origin)||payload.code!==origin.code||payload.key!==origin.key||payload.seat!==origin.seat||payload.story.version!==origin.story.version)return null
 const e=payload.story.inspections.find(e=>e.id===id),record=payload.story.records.find(e=>e.id===id)
 if(e)return {source:e,review:false}
 if(record)return {source:record,review:true}
 return null
}
function openStoryInspection(origin,payload,id){
 const inspected=storyInspectionFromReceipt(origin,payload,id)
 if(!inspected)return
 const {source:e,review}=inspected,token={code:origin.code,key:origin.key,seat:origin.seat,id:e.id}
 const actual=()=>storySame(origin)&&room.key===token.key
 const alive=()=>actual()&&panel.open&&$('story-inspection')===workspace
 const isWitness=e.kind==='testimony'
 const visual=e.visual&&Array.isArray(e.visual.rows)?e.visual:null
 speech(e.title,isWitness?'Listen to the recorded statement, then file what this person actually said.':'Examine the physical record. Turn it over or use the readable text alternative to look closely at the marked details.',[])
 panel.classList.add('deduction','inspection')
 const workspace=document.createElement('section');workspace.id='story-inspection';workspace.className='artifact-workspace story-inspection'
 $('responses').before(workspace);$('responses').replaceChildren()
 const esc=escapeText,rows=visual?visual.rows.filter(row=>Array.isArray(row)&&row.length>=2):[]
 const renderRows=rows.map(row=>'<div class="story-paper-row"><span>'+esc(row[0])+'</span><strong>'+esc(row[1])+'</strong></div>').join('')
 workspace.innerHTML='<article class="artifact-card"><small>'+esc(isWitness?'Witness testimony':visual?.type==='photo-index'?'Photo index · recorded labels':'Physical record · readable reconstruction')+'</small><h3>'+esc(e.title)+'</h3>'+
 (isWitness?'':'<div id="story-paper-well" class="story-paper-well" tabindex="0" aria-label="Evidence record. Drag horizontally or use Left and Right to turn, or press Flip."><div id="story-paper" class="story-paper"><div id="story-paper-front" class="story-paper-face"><small>Lantern Quay · Case evidence</small><b>'+esc(e.title)+'</b><span>Turn to read the recorded details</span></div><div id="story-paper-back" class="story-paper-face" hidden><small>Source contents</small><h3>'+esc(visual?.heading||e.title)+'</h3>'+renderRows+'</div></div></div><div class="artifact-controls" aria-label="Inspect record"><button type="button" id="story-flip">Flip</button><button type="button" id="story-zoom-in">Zoom in</button><button type="button" id="story-zoom-out">Zoom out</button><button type="button" id="story-reset">Reset view</button><button type="button" id="story-alt">Read text alternative</button></div>')+
 '<section class="artifact-detail story-exact" id="story-transcript" role="region" aria-label="Exact observed source text"'+(isWitness||review?'':' hidden')+'>'+esc(e.text)+'</section></article>'
 if(isWitness){
  const head=$('page').querySelector('.conversation-head')
  head.querySelector('button')?.remove()
  voiceButton(head,'m1_testimony_'+e.id,'Listen to witness',true,()=>{head.querySelector('.listen-line')?.remove();listenButton(head,'Listen',e.text,e.title,true)})
 }
 let flipped=false,zoom=1,tilt=0,seen=isWitness||review,drag=null
 const controls=$('responses')
 const action=(name,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=name;b.onclick=fn;controls.append(b);return b}
 let submitting=false
 const fill=()=>{
 controls.replaceChildren()
 if(review){action('Back to scene',()=>panel.close());action('Open evidence file',()=>openStorySection('Evidence'));return}
 if(!seen){action('Keep investigating',()=>panel.close());return}
 const options=Array.isArray(e.detailOptions)&&e.detailOptions.length?e.detailOptions:[{id:'record',label:isWitness?'File this statement':'Record this observation'}]
 if(e.detailOptions?.length){const hint=document.createElement('p');hint.className='story-observation-question';hint.textContent='Which detail is actually recorded on this source?';controls.append(hint)}
 for(const option of options)action(option.label,async()=>{
 if(!alive()||submitting)return
 submitting=true;for(const b of controls.querySelectorAll('button'))b.disabled=true
 try{
 const reply=await send('murder-record',{recordId:e.id,detail:option.id},true)
 if(!alive())return
 const filed=reply?.type==='room'&&reply.code===origin.code&&reply.key===origin.key&&reply.seat===origin.seat&&reply.story?.version===origin.story.version&&reply.story.records.some(x=>x.id===e.id)
 if(filed){fx('find');speech('Record filed · '+e.title,e.text,[['Back to scene',()=>panel.close()],['Review evidence',()=>openStorySection('Evidence')],...(!room.solo?[['Build connections',()=>openStorySection('Connections')]]:[])])}
 else if(reply?.type!=='error')$('error').textContent='Record not confirmed. Inspect the actual source and retry.'
 }finally{if(alive()){submitting=false;for(const b of controls.querySelectorAll('button'))b.disabled=false}}
 })
 action('Back to scene',()=>panel.close())
 }
 function draw(){
 if(isWitness)return
 $('story-paper-front').hidden=flipped;$('story-paper-back').hidden=!flipped
 $('story-paper').style.transform='perspective(660px) rotateY('+tilt+'deg) scale('+zoom+')'
 $('story-flip').setAttribute('aria-pressed',String(flipped))
 }
 const reveal=()=>{const first=!seen;seen=true;flipped=true;tilt=0;$('story-transcript').hidden=false;draw();if(first)fill()}
 const flip=()=>{if(!flipped)reveal();else{flipped=false;tilt=0;draw()}}
 if(!isWitness){
 const stage=$('story-paper-well')
 $('story-flip').onclick=flip;$('story-alt').onclick=reveal
 $('story-zoom-in').onclick=()=>{zoom=Math.min(1.55,zoom+.15);draw()};$('story-zoom-out').onclick=()=>{zoom=Math.max(.85,zoom-.15);draw()}
 $('story-reset').onclick=()=>{zoom=1;tilt=0;flipped=false;draw()}
 stage.onpointerdown=event=>{drag={id:event.pointerId,x:event.clientX};stage.setPointerCapture?.(event.pointerId)}
 stage.onpointermove=event=>{if(drag?.id!==event.pointerId)return;const dx=event.clientX-drag.x;tilt=Math.min(58,Math.max(-58,dx*.45));draw()}
 stage.onpointerup=event=>{if(drag?.id!==event.pointerId)return;const moved=Math.abs(event.clientX-drag.x);drag=null;tilt=0;if(moved>=48)flip();else draw()}
 stage.onpointercancel=stage.onlostpointercapture=()=>{drag=null;tilt=0;draw()}
 stage.onkeydown=event=>{if(['ArrowLeft','ArrowRight',' ','Enter'].includes(event.key)){event.preventDefault();event.stopPropagation();flip()}}
 if(review)reveal();else draw()
 }
 fill()
}

function murderJournal(){
 const r=room,s=r.story,scope=storyKey(r),esc=escapeText
 if(storyScope!==scope){storyScope=scope;storySection='Case';storyQuery='';storySelectedConclusion='';storyRecordSelection=[];storyVoteDraft={...s.ownVote}}
 const store=readStoryUi(r),known=new Map(s.records.map(e=>[e.id,e])),common=storyCommon(r),commonIds=new Set(common.map(e=>e.id)),formed=new Map(s.conclusions.filter(c=>c.formed).map(c=>[c.id,c]))
 storyRecordSelection=storyRecordSelection.filter(id=>commonIds.has(id))
 const save=()=>{if(storySame(r))try{sessionStorage[scope]=JSON.stringify(store)}catch{tell('Private notes could not be saved.')}}
 const buttons=[]
 const btn=(name,fn,style='',disabled=false)=>{const id='sb'+buttons.length;buttons.push([id,fn]);return '<button type="button" class="'+style+'" id="'+id+'"'+(disabled?' disabled':'')+'>'+esc(name)+'</button>'}
 const go=section=>{if(!storySame(r))return;storySection=section;storyQuery='';fx('paper');murderJournal()}
 const location=id=>storyLocation(r,id)?.title||'Case source'
 const labels=ids=>ids.map(id=>known.get(id)?.title||formed.get(id)?.label).filter(Boolean)
 const pinned=r.board?r.board.pins:store.pins
 const toggle=(arr,id)=>{fx('stamp');if(!storySame(r)||!known.has(id))return;const i=arr.indexOf(id);if(i<0)arr.push(id);else arr.splice(i,1);save();murderJournal()}
 const sections=['Case','Evidence','People','Places','Timeline','Connections','Notes','Accuse',...(s.closed?['Resolution']:[])]
 if(!sections.includes(storySection))storySection='Case'
 const search='<label class="story-search">Search your case file<input id="story-search" type="search" value="'+esc(storyQuery)+'" placeholder="Search recorded evidence"></label><p id="story-matches" role="status"></p>'
 const card=(title,body,meta='',searchText=title,cls='')=>'<article class="record story-record '+cls+'" data-story-search="'+esc(searchText)+'"><small>'+esc(meta)+'</small><h3>'+esc(title)+'</h3>'+body+'</article>'
 const placeBtn=e=>btn('Visit source',()=>storyGo(r,e.location))
 let page=''
 if(storySection==='Case'){
 const plan=storyPlan(r)
 const primary=()=>plan.action==='Copy room code'?$('code').click():go(plan.section)
 page='<small class="field-role">Active murder investigation · '+esc(r.role)+'</small><h2>'+esc(s.title)+'</h2><p class="scene-text">'+esc(s.brief)+'</p><section class="next-lead"><small>Investigation objective</small><h3>'+esc(plan.label)+'</h3><p>'+esc('Explore the known scene, examine sources and compare actual records, not guesses.')+'</p><div class="tools">'+btn(plan.action,primary,'hot')+(plan.explore&&plan.section!=='Places'?btn('Explore known locations',()=>go('Places')):'')+btn('Free field hint',pocketHint)+btn('Continue investigating',()=>panel.close())+'</div></section>'
 page+='<section class="story-hint"><b>At the scene</b><p>Enter the cinema, then take the side door into the office. Walk close to furniture or tap an object. Check the grain, seals and edges. Tools are optional.</p>'+btn('Visit cinema',()=>storyGo(r,'office'))+'</section>'
 page+='<section class="story-case-summary"><h3>Victim</h3><strong>'+esc(s.victim.name)+'</strong><p>'+esc(s.victim.role)+'</p><h3>Your investigation</h3><p>'+s.records.length+' recorded sources · '+formed.size+' established findings'+(r.solo?'':' · New records are shared automatically.')+'</p><div class="tools">'+btn('Open evidence',()=>go('Evidence'))+btn('People of interest',()=>go('People'))+btn('Locations',()=>go('Places'))+'</div></section>'
 }
 if(storySection==='Evidence'){
 page=search+'<p class="story-hint">Only sources filed in your case are shown as evidence. An interview is a claim, not proof by itself.</p>'
 for(const [key,entry] of Object.entries(fieldBook(r)) as any){
  const info=profile(key)
  if(!info||!Array.isArray(entry.notes)||(!entry.notes.length&&!entry.photo&&!entry.sharedPhoto))continue
  const photo=typeof entry.photo==='string'&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(entry.photo)?'<img class="lab-photo" alt="Scene photograph" src="'+entry.photo+'">':''
  const shared=entry.sharedPhoto?'<figure><img class="lab-photo" alt="Shared field photo" src="'+entry.sharedPhoto+'"><figcaption>Shared print</figcaption></figure>':''
  const share=!r.solo&&entry.notes.length?btn('Quote in shared notes',async()=>{
   if(!storySame(r))return
   const ok=await send('note',{text:(info.name+' · '+entry.notes.join(' / ')).slice(0,380),noteId:crypto.randomUUID()})
   if(ok)tell('Observations shared in Notes.')
  }):''
  page+='<details class="story-hint"><summary>Field notes · '+esc(info.name)+'</summary>'+photo+shared+entry.notes.map(n=>'<p>'+esc(n)+'</p>').join('')+share+'</details>'
 }
 if(typeof tutorialActive==='function'&&tutorialActive(r)&&s.records.length){tutorialOpenedJournal(r);page+='<section class="coach-inline"><div><small>Investigation guide</small><strong>Review your acquired record</strong><p>Choose Pin or Mark reviewed on a recorded source.</p></div>'+btn('Skip guide',()=>tutorialStop(r,'skipped'))+'</section>'}
 page+='<div class="cards">'
 for(const e of [...s.records].sort((a,b)=>Number(pinned.includes(b.id))-Number(pinned.includes(a.id))||(a.foundAt||0)-(b.foundAt||0))){
 const meta=(e.kind==='testimony'?'Testimony':'Recorded source')+' · '+location(e.location)
 page+=card(e.title,'<p class="story-exact">'+esc(e.text)+'</p><div class="record-meta">'+esc('Filed '+storyTime(e.foundAt)+(r.solo?'':e.foundBy===r.seat?' · You':' · Partner'))+'</div><div class="tools">'+btn('Inspect in 3D',()=>examineCopy(e.title,e.text))+btn(pinned.includes(e.id)?'Unpin':'Pin',()=>r.board?send('board',{items:[e.id],present:!pinned.includes(e.id)}):toggle(store.pins,e.id))+btn(store.checked.includes(e.id)?'Reviewed ✓':'Mark reviewed',()=>toggle(store.checked,e.id))+(!r.solo&&e.seat===r.seat&&!e.shared&&!s.closed?btn('Share with partner',()=>send('murder-share',{recordId:e.id}),'hot'):e.shared?'<span class="story-badge">Shared</span>':'')+placeBtn(e)+'</div>',meta,[e.title,location(e.location),e.text,e.person].filter(Boolean).join(' '),'got')
 }
 page+='</div>'
 const missing=s.resources.filter(e=>!e.collected).length
 if(missing)page+='<p class="story-hint">'+missing+' sources remain unfiled in your current case scope. Return to the scene and make your own discoveries.</p>'+btn('Explore known locations',()=>go('Places'))
 }
 if(storySection==='People'){
 page='<h3>People of interest</h3><p>These are the known public facts. A plausible motive is not proof of guilt.</p><div class="cards">'+s.suspects.map(p=>card(p.name,'<p>'+esc(p.public)+'</p>',p.role)).join('')+'</div><h3>Filed testimony</h3>'
 const testimony=s.records.filter(e=>e.kind==='statement'||e.kind==='testimony')
 page+=testimony.length?'<div class="cards">'+testimony.map(e=>card(e.title,'<p class="story-exact">'+esc(e.text)+'</p><p class="record-meta">'+esc(location(e.location)+' · Filed '+storyTime(e.foundAt))+'</p>', 'Witness claim, not independently established',e.title,'got')).join('')+'</div>':'<p>No witness statements filed yet. Follow the case sources.</p>'
 }
 if(storySection==='Places'){
 page='<h3>Known investigation locations</h3><p>Child rooms are reached through their listed public venue. Travel takes you to the actual exterior entrance, not into the crime scene.</p><div class="cards">'+s.locations.map(l=>card(l.title,'<p>'+esc(l.description)+'</p>'+(l.accessVia?'<p class="record-meta">'+esc('Entrance: '+l.accessVia)+'</p>':'')+btn('Travel to entrance',()=>storyGo(r,l.id),'',!storyDestination(r,l)),l.accessVia?'Interior room':'Public venue')).join('')+'</div>'
 }
 if(storySection==='Timeline'){
 page='<h3>Established findings</h3><p>Incident chronology comes from the contents of acquired records; the filing times below are real play-session timestamps.</p>'
 for(const c of formed.values())page+=card(c.label,'<p class="story-exact">'+esc(c.text)+'</p><p class="record-meta">'+esc(labels(c.recordIds||[]).join(' · '))+'</p>','Established finding','', 'got')
 if(!formed.size)page+='<p>No findings established yet. Use Connections to test your evidence.</p>'
 page+='<h3>Record history</h3>'+[...s.records].sort((a,b)=>(a.foundAt||0)-(b.foundAt||0)).map(e=>card(e.title,'<p>'+esc(location(e.location))+'</p>',storyTime(e.foundAt),'','got')).join('')
 }
 if(storySection==='Connections'){
 page=btn('Open evidence desk',pinboard)+(r.board?threadPanel(r,btn):'')+'<h3>Build your case</h3><p>Select a question, then choose relevant filed records. Three findings unlock the accusation. Optional findings earn 10 points each.</p><div class="story-conclusions">'
 const required=id=>s.accusation.requiredProof.includes(id)
 for(const c of [...s.conclusions].sort((a,b)=>Number(required(b.id))-Number(required(a.id)))){
 const unmet=(c.requires||[]).filter(id=>!formed.has(id))
 const selected=c.id===storySelectedConclusion
 page+='<article class="record story-conclusion '+(c.formed?'got':'')+'"><small>'+esc(c.formed?'Established':required(c.id)?'Required':'Optional · +10')+'</small><h3>'+esc(c.label)+'</h3>'+(c.formed?'<p>'+esc(c.text)+'</p><p class="record-meta">'+esc(labels(c.recordIds||[]).join(' · '))+'</p>':unmet.length?'<p>'+esc('First establish: '+unmet.map(id=>s.conclusions.find(x=>x.id===id)?.label||id).join(' · '))+'</p>':c.tool==='access-timeline'?btn('Open physical light table',()=>openStoryReconstruction(r,c),'hot',s.closed):btn(selected?'Selecting records':'Choose records',()=>{storySelectedConclusion=c.id;storyRecordSelection=[];murderJournal();$('story-selection')?.scrollIntoView({block:'start',behavior:'instant'})},selected?'active':'',s.closed))+'</article>'
 }
 page+='</div>'
 const c=s.conclusions.find(x=>x.id===storySelectedConclusion&&!x.formed&&!x.tool&&!(x.requires||[]).some(id=>!formed.has(id)))
 if(c&&!s.closed){
 page+='<section class="story-selection" id="story-selection"><h3>'+esc(c.label)+'</h3><p>'+storyRecordSelection.length+' selected · choose only directly relevant sources (up to 8).</p><div class="story-record-list">'
 for(const e of common){const on=storyRecordSelection.includes(e.id);page+='<article class="record"><small>'+esc(location(e.location))+'</small><h3>'+esc(e.title)+'</h3><p>'+esc(e.text)+'</p>'+btn(on?'Selected ✓':'Select this record',()=>{if(on)storyRecordSelection=storyRecordSelection.filter(id=>id!==e.id);else if(storyRecordSelection.length<8)storyRecordSelection.push(e.id);murderJournal()},on?'active':'',!on&&storyRecordSelection.length>=8)+'</article>'}
 page+='</div>'+btn('Test this connection',()=>{if(storySame(r)&&storyRecordSelection.length)send('murder-connect',{conclusionId:c.id,recordIds:[...storyRecordSelection]})},'hot',!storyRecordSelection.length)+'</section>'
 }
 }
 if(storySection==='Notes'){
 page='<h3>Private scratchpad</h3><textarea id="story-pad" rows="5" maxlength="10000" aria-label="Private scratchpad" placeholder="Record your own theory…"></textarea><small>Saved in this browser, for your seat only.</small><h3>Shared case notes</h3><p id="messages" class="story-exact"></p><form id="post"><input required maxlength="500" aria-label="Team note" placeholder="Share a deduction"><button>Post note</button></form>'
 }
 if(storySection==='Accuse'){
 if(s.closed){page='<h3>Case closed</h3>'+btn('Read resolution',()=>go('Resolution'),'hot')}
 else{
 const missing=s.accusation.requiredProof.filter(id=>!formed.has(id))
 page='<h3>Submit a supported explanation</h3><p>Choose your explanation. Required findings are attached automatically. In duo both detectives must agree before resolution.</p>'
 if(s.review)page+='<p role="status" class="story-review">'+esc(s.review)+'</p>'
 page+='<p class="record-meta">'+esc(r.solo?'Solo investigation':(s.votes[r.seat]?'Your accusation submitted':'Your accusation not submitted')+' · '+(s.votes[1-r.seat]?'Partner has submitted':'Partner has not submitted'))+'</p>'
 if(missing.length)page+='<section class="next-lead"><strong>Establish the required findings first</strong><p>'+esc(missing.map(id=>s.conclusions.find(c=>c.id===id)?.label||id).join(' · '))+'</p>'+btn('Review connections',()=>go('Connections'),'hot')+'</section>'
 else{
 const proofIds=[...s.accusation.requiredProof]
 storyVoteDraft.proofIds=proofIds
 page+='<form id="story-vote" class="story-vote">'
 for(const f of s.accusation.fields)page+='<label>'+esc(f.label)+'<select required data-vote-field="'+esc(f.id)+'"><option value="">Choose…</option>'+f.options.map(o=>'<option value="'+esc(o.id)+'"'+(storyVoteDraft[f.id]===o.id?' selected':'')+'>'+esc(o.label)+'</option>').join('')+'</select></label>'
 page+='<fieldset><legend>Evidence attached automatically</legend>'+proofIds.map(id=>formed.get(id)).map(c=>'<p><strong>'+esc(c.label)+'</strong><br>'+esc(c.text)+'</p>').join('')+'</fieldset><button type="submit" class="hot">Submit accusation</button></form>'
 }
 }
 }
 if(storySection==='Resolution'&&s.closed)page='<small>Case closed · Established explanation</small><h2>'+esc(s.title)+'</h2><p class="scene-text story-exact">'+esc(s.resolution)+'</p><p class="story-exact">'+esc(s.debrief)+'</p><div class="tools">'+btn('Review findings',()=>go('Timeline'))+btn('Back to cases',quit,'hot')+'</div>'
 const scroll=mode==='journal'&&$('bookbody')?$('bookbody').scrollTop:0
 show('journal','<section class="book murder-book"><header class="bookhead"><div><small>Lantern Quay / Murder case</small><h2>'+esc(s.title)+'</h2></div><div class="story-status">'+s.records.length+' filed · '+formed.size+' findings<br><small>'+esc(r.solo?'Solo':r.role)+'</small></div></header><div class="tabs" role="navigation" aria-label="Case file">'+sections.map(x=>btn(x,()=>go(x),x===storySection?'active':'')).join('')+'</div><div id="bookbody">'+page+'</div><footer>'+btn('Map',map)+btn('Keep investigating',()=>panel.close())+btn(s.closed?'Resolution':'Accuse',()=>go(s.closed?'Resolution':'Accuse'),'hot')+'</footer></section>')
 if(storySection==='Case')voiceButton($('bookbody').querySelector('.scene-text'),'m1_narrator_brief','Listen to briefing')
 for(const [id,fn] of buttons)$(id).onclick=()=>{if(storySame(r))fn()}
 $('bookbody').scrollTop=scroll
 if($('story-search')){
 const input=$('story-search');input.oninput=()=>{storyQuery=input.value;let n=0;for(const e of $('bookbody').querySelectorAll('[data-story-search]')){e.hidden=!(e.dataset.storySearch||'').toLowerCase().includes(storyQuery.trim().toLowerCase());if(!e.hidden)n++}$('story-matches').textContent=n+' matching sources'};input.oninput()
 }
 if($('story-pad')){
 const pad=$('story-pad'),draft=$('post').querySelector('input')
 pad.value=store.pad;pad.oninput=()=>{store.pad=pad.value.slice(0,10000);save()}
 draft.value=readNoteDraft(r).text;draft.oninput=()=>editNoteDraft(r,draft.value)
 $('post').onsubmit=async e=>{e.preventDefault();if(!storySame(r))return;let sent;try{sent=prepareNoteDraft(r,draft.value)}catch{return}if(!sent)return;const submit=$('post').querySelector('button');submit.disabled=true;const ok=await send('note',{text:sent.text.trim(),noteId:sent.id,index:0});if(ok&&clearConfirmedNote(r,sent)&&storySame(r)&&$('post')){const input=$('post').querySelector('input');if(input.value===sent.text)input.value=''}else if(!ok&&storySame(r)&&$('post'))$('error').textContent='Note not confirmed. Your draft is kept.';if(submit.isConnected)submit.disabled=false};notes()
 }
 if($('story-vote')){
 const form=$('story-vote')
 for(const el of form.querySelectorAll('[data-vote-field]'))el.onchange=()=>{storyVoteDraft[el.dataset.voteField]=el.value}
 form.onsubmit=e=>{e.preventDefault();if(!storySame(r)||room.story.closed)return
 const out={};for(const f of room.story.accusation.fields){if(!f.options.some(o=>o.id===storyVoteDraft[f.id])){$('error').textContent='Choose an option for each question.';return}out[f.id]=storyVoteDraft[f.id]}
 const real=new Set(room.story.conclusions.filter(c=>c.formed).map(c=>c.id)),proofIds=[...new Set(storyVoteDraft.proofIds)].filter(id=>real.has(id))
 if(!room.story.accusation.requiredProof.every(id=>proofIds.includes(id))){$('error').textContent='Select the required established findings that support your explanation.';return}
 send('murder-vote',{...out,proofIds})}
 }
}

// Legacy earned hints retain their actual count and point penalty, but
// never expose old answer-like hint strings. The guidance uses only what
// this seat already knows and the publicly shown reasoning categories.
function safeReasoningHints(a){
 const filed=a.spots.filter(e=>e.found).length
 const labels=[...(a.fields||[]),String(a.rules||'')].join(' ').toLowerCase()
 const approach=/clock|time|hour|minute|interval/.test(labels)?'Put each reported time on the same reference scale. Compare independent time evidence before choosing an interval.':/lie|liar|truth|false|contradict/.test(labels)?'Separate each claim into its individual parts. Test each part against facts rather than assuming an entire speaker is truthful or false.':/order|position|slot|sequence|route|before|after|between/.test(labels)?'Draw a blank row of slots or a simple route. Place only relationships supported by the records, then test both possible directions.':'Compare two independently recorded sources. Try a candidate explanation and look for a fact that would contradict it.'
 const tips=[filed?'Write one observation per acquired record. Keep what was directly observed separate from interpretation.':'Begin by observing the known scenes and filing evidence. Do not commit to a theory from a single recollection.',approach,'Test a competing explanation against every established record. If one fact does not fit, revise the theory rather than discarding the evidence.']
 return Array.from({length:Math.min(3,Array.isArray(a.hints)?a.hints.length:0)},(_,i)=>tips[i])
}
function pinboard(){
 const r=room,a=current(),key='desk:'+r.code+':'+r.id+':'+r.pages.length+':'+r.seat
 const files=r.story?storyCommon(r):a.spots.filter(q=>q.found).map(q=>({id:String(q.id),title:place(r.id,q.id),text:q.lines.join(' ')}))
 let data={xy:{},links:[]},first='',moved=false
 try{data=JSON.parse(localStorage.getItem(key))||data}catch{}
 const save=()=>{try{localStorage.setItem(key,JSON.stringify(data))}catch{}}
 show('pinboard','<h2>Evidence desk</h2><button id="pb-back">Back to journal</button> <button id="pb-reset">Arrange cards</button><p>Drag the tabs to arrange. Select two cards to add or remove a thread. '+(r.board?'Threads are shared. Your layout stays personal.':'')+'</p>'+
 (files.length?'':'<p>Collect or share evidence to start a thread.</p>')+'<div class="pb-scroll"><div id="pb-table"><svg width="100%" height="100%"></svg>'+
 files.map(q=>'<article><button aria-label="Move card">⠿</button><button><b>'+escapeText(q.title)+'</b><br>'+escapeText(q.text)+'</button></article>').join('')+'</div></div>')
 $('pb-back').onclick=journal
 $('pb-reset').onclick=()=>{data.xy={};save();pinboard()}
 const desk=$('pb-table'),cards=Array.from(desk.querySelectorAll('article')),svg=desk.querySelector('svg')
 const cols=Math.max(2,Math.min(4,Math.floor(desk.parentElement.clientWidth/202)))
 desk.style.width=cols*205+'px';desk.style.height=Math.max(395,Math.ceil(files.length/cols)*180+60)+'px'
 const links=()=>room.board?.links||data.links
 function draw(){
  svg.replaceChildren()
  for(const link of links()){
   const [u,v]=link.split('|').map(id=>cards[files.findIndex(f=>String(f.id)===id)])
   if(!u||!v)continue
   const line=document.createElementNS('http://www.w3.org/2000/svg','line')
   for(const [el,i] of [[u,1],[v,2]]){line.setAttribute('x'+i,String(el.offsetLeft+89));line.setAttribute('y'+i,String(el.offsetTop+11))}
   svg.append(line)
  }
 }
 cards.forEach((el,i)=>{
  const id=String(files[i].id),[handle,note]=el.querySelectorAll('button')
  function move(x,y){
   el.style.left=Math.max(0,Math.min(desk.clientWidth-180,x))+'px'
   el.style.top=Math.max(0,Math.min(desk.clientHeight-155,y))+'px'
   data.xy[id]=[el.offsetLeft,el.offsetTop];draw()
  }
  const xy=data.xy[id]||[14+i%cols*205,20+Math.floor(i/cols)*180]
  move(xy[0],xy[1])
  handle.onpointerdown=e=>{
   const x=el.offsetLeft-e.clientX,y=el.offsetTop-e.clientY
   handle.setPointerCapture(e.pointerId);el.style.zIndex='3'
   handle.onpointermove=p=>move(x+p.clientX,y+p.clientY)
   handle.onlostpointercapture=()=>{handle.onpointermove=null;el.style.zIndex='';save()}
  }
  handle.onkeydown=e=>{
   const d=['ArrowLeft','ArrowUp','ArrowRight','ArrowDown'].indexOf(e.key)
   if(d<0)return
   e.preventDefault();e.stopPropagation();move(el.offsetLeft+[-12,0,12,0][d],el.offsetTop+[0,-12,0,12][d]);save()
  }
  note.onclick=()=>{
   if(!first){first=id;el.classList.add('marked');return}
   const pair=[first,id];first='';cards.forEach(c=>c.classList.remove('marked'))
   if(pair[0]===id)return
   const old=links().find(k=>k===pair.join('|')||k===id+'|'+pair[0])
   if(r.board)send('board',{items:pair,present:!old})
   else{data.links=old?data.links.filter(k=>k!==old):[...data.links,pair.join('|')];save();draw()}
  }
 })
 draw()
}
function journal(){
 if(room?.story)return murderJournal()
 const r=room,a=current(),key='book'+r.code+caseSuffix(r)+'-'+r.seat+'-'+r.pages.length
 let data={pins:[],checked:[],links:[],ranks:{}}
 try{const legacy='book'+r.code+'-'+r.pages.length;if(!caseSuffix(r)&&r.solo&&!sessionStorage[key]&&sessionStorage[legacy]){sessionStorage[key]=sessionStorage[legacy];sessionStorage.removeItem(legacy)}const saved=JSON.parse(sessionStorage[key]||'null');if(saved&&Array.isArray(saved.pins)&&Array.isArray(saved.checked)&&Array.isArray(saved.links)&&saved.ranks&&typeof saved.ranks==='object')data=saved}catch{}
 const save=()=>{try{sessionStorage[key]=JSON.stringify(data)}catch{tell('Journal changes could not be saved in this browser.')}}
 const deskPins=r.board?r.board.pins.map(Number):data.pins
 const sections=['Brief','Evidence','Board','Collection','Notes','History']
 if(boardIndex!==r.pages.length){boardIndex=r.pages.length;chosen='';query='';filter='All'}
 const go=i=>{if($('bookbody'))$('bookbody').scrollTop=0;tab=i;query='';filter='All';fx('paper');journal()}
 const buttons=[]
 function btn(name,fn,style=''){
 const id='jb'+buttons.length;buttons.push([id,fn])
 return '<button class="'+style+'" id="'+id+'">'+escapeText(name)+'</button>'
 }
 const spot=s=>place(r.id,s.id)
 function destination(id){
 const d=mapData(),[x,z]=d.houses[Math.floor(id/4)]
 panel.close();travel(x,z+4.2)
 }
 function toggle(arr,v){fx('stamp');const i=arr.indexOf(v);if(i<0)arr.push(v);else arr.splice(i,1);save();journal()}
 function witnessCards(page,interactive=false){
 const topics=Array.isArray(page.interviews)?page.interviews:[],shared=Array.isArray(page.corroborated)?page.corroborated:[]
 if(!topics.length&&!shared.length)return ''
 return '<section class="witness-list"><h3>Witness statements</h3><p>Recollections are claims until checked against evidence.</p><div class="cards">'+topics.map(t=>{
 const venue=venues.find(v=>v.id===t.venue),status=t.challenged?'Corroborated':t.heard?'Statement heard':'Not interviewed'
 return '<article class="record '+(t.challenged?'got':'')+'"><small>'+escapeText(status)+'</small><h3>'+escapeText(t.host+' · '+t.title)+'</h3><p>'+escapeText(venue?.name||'Town witness')+'</p>'+
 (t.heard&&t.claim?'<p class="statement">'+escapeText(t.claim)+'</p>':'')+
 (t.challenged&&t.correction?'<p class="correction">'+escapeText(t.correction)+'</p>':'')+
 (interactive&&t.active&&!t.challenged&&typeof openInterview==='function'?btn(t.heard?'Review / present evidence':'Visit witness',()=>openInterview(t.id)):'')+'</article>'
 }).join('')+shared.map(t=>'<article class="record got"><small>Partner verified</small><h3>'+escapeText(t.title)+'</h3><p>Your partner checked this statement using their own case file. Ask them about it in Case notes.</p></article>').join('')+'</div></section>'
 }
 let page=''
 if(tab===0){
 page='<small class="field-role">Act '+r.pages.length+' of 4 · '+escapeText(r.role)+'</small><h2>'+escapeText(a.name)+'</h2>'
 const lead=a.leadsLeft
 page+='<section class="next-lead"><small>Investigation objective</small><h3>'+escapeText(a.answers?'Theory confirmed':lead?'Find your next piece of evidence':!r.solo&&!r.online?'Invite your partner':'Build your theory')+'</h3>'
 page+=lead?'<p>'+(r.solo?'':'Either detective can collect clues. ')+'File '+a.leadsLeft+' more to unlock deduction. Additional clues earn 5 points each.</p><div class="tools">'+btn('Open town map',map,'hot')+btn('Start investigating',()=>panel.close())+'</div>':a.answers?'<p>'+escapeText(a.reveal)+'</p>'+btn('See resolution',result,'hot'):!r.solo&&!r.online?'<p>Share the room code to invite your partner. Both detectives can search every location.</p>'+btn('Copy room code',()=>$('code').click()):btn('Open deduction',deduce,'hot')
 page+='</section><p class="scene-text">'+escapeText(a.scene)+'</p>'+witnessCards(a,true)+'<h3>Deduction rules</h3><div class="rule">'+escapeText(a.rules)+'</div><h3>People of interest</h3><div class="tools">'+r.cast.map(x=>btn(x,()=>{tab=1;filter='All';query=x;journal()})).join('')+'</div>'
 page+='<details><summary>Side challenge</summary><p>'+escapeText(a.fun)+'</p></details>'+safeReasoningHints(a).map((x,i)=>'<p><b>Reasoning hint '+(i+1)+'</b> '+escapeText(x)+'</p>').join('')
 if(!a.answers)page+=btn('Free field hint',pocketHint)
 if(!a.answers&&a.hints.length<3)page+=btn('Request reasoning hint · costs 15 completion points',()=>send('hint',{count:a.hints.length}))
 }
 if(tab===1||tab===3){
 const clues=tab===1
 const options=clues?['All','Found','Missing','Pinned','Reviewed']:['All','Recorded','Missing']
 if(!options.includes(filter))filter='All'
 page='<div class="tools"><input id="searchbook" type="search" placeholder="Search '+(clues?'evidence or names':'items or venues')+'" value="'+escapeText(query)+'">'+options.map(f=>btn(f,()=>{filter=f;journal()},filter===f?'active':'')).join('')+'</div><div id="matches"></div><div class="cards">'
 const list=clues?[...a.spots].sort((s,t)=>Number(deskPins.includes(t.id))-Number(deskPins.includes(s.id))):catalog
 for(const s of list){
 const found=clues?s.found:collected(s.id),pin=(clues?deskPins:data.pins).includes(s.id),read=data.checked.includes(s.id)
 if((filter==='Found'||filter==='Recorded')&&!found||filter==='Missing'&&found||filter==='Pinned'&&!pin||filter==='Reviewed'&&!read)continue
 const searchText=clues?(found?[spot(s),...s.lines].join(' '):'Unfiled source'):[s.name,s.v.name,s.v.stations[s.k]].join(' ')
 page+='<article class="record '+(found?'got':'')+'" data-search="'+escapeText(searchText)+'"><small>'+(found?'✓ ': '○ ')+escapeText(clues?(found?(s.foundBy===1-r.seat&&!r.solo?'Partner · ':'')+spot(s):'Unfiled source'):s.v.name+' · '+s.v.stations[s.k])+'</small>'
 if(clues){
 page+='<p>'+(found?s.lines.join('<br>'):'Investigate the known scenes')+'</p><div class="tools">'+(found?btn('Inspect in 3D',()=>examineCopy(spot(s),s.lines.join(' ')))+btn(pin?'Unpin':'Pin',()=>r.board&&clues?send('board',{items:[String(s.id)],present:!pin}):toggle(data.pins,s.id))+btn(read?'Reviewed ✓':'Mark reviewed',()=>toggle(data.checked,s.id))+btn('Link',()=>{chosen=String(s.id);go(2)})+(s.artifact&&s.inspection&&typeof inspectRecordedArtifact==='function'?btn('Inspect record',()=>inspectRecordedArtifact(s.id)):''):btn('Open map',map))+'</div>'
 }else page+='<h3>'+s.name+'</h3>'+btn('Visit',()=>{panel.close();travel(s.v.x,s.v.z+4.26)})
 page+='</article>'
 }
 page+='</div>'
 }
 if(tab===2){
 const found=[...a.spots].filter(s=>s.found)
 page=btn('Open evidence desk',pinboard)+'<h3>Connections</h3><p>Select two pieces of evidence to link them. Select a connection to remove it.</p><div class="tools">'
 for(const s of found)page+=btn(spot(s),()=>{
 if(chosen&&chosen!==String(s.id)){const pair=[Number(chosen),s.id].sort((a,b)=>a-b).join('-');if(r.board)send('board',{items:pair.split('-'),present:true});else if(!data.links.includes(pair))data.links.push(pair);chosen='';save()}else chosen=chosen?'':String(s.id)
 journal()},String(s.id)===chosen?'active':'')
 page+='</div>'
 if(!found.length)page+=btn('Find your first clue',()=>go(1))
 if(chosen)page+='<p>'+found.find(s=>s.id===+chosen)?.lines.join(' ')+'</p>'
 for(const pair of (r.board?r.board.links.map(k=>k.replace('|','-')):data.links)){
 const duo=pair.split('-').map(id=>found.find(s=>s.id===+id))
 if(duo.every(Boolean))page+='<article class="link">'+btn(duo.map(spot).join(' ↔ ')+' ×',()=>r.board?send('board',{items:pair.split('-'),present:false}):toggle(data.links,pair))+'<p>'+duo.map(s=>s.lines.join(' ')).join('<br>')+'</p></article>'
 }
 page+=witnessCards(a,true)
 page+='<h3>Suspect tracker</h3><p>Tap a name to cycle Open → Suspect → Cleared. These are your notes, not verified outcomes.</p><div class="tools">'+r.cast.map(x=>btn(x+' · '+['Open','Suspect','Cleared'][data.ranks[x]||0],()=>{data.ranks[x]=((data.ranks[x]||0)+1)%3;save();journal()},data.ranks[x]===1?'active':'')).join('')+'</div>'
 }
 if(tab===4)page='<h3>Private scratchpad</h3><textarea id="pad" rows="5" placeholder="Write a timeline or a theory…"></textarea><small id="saved">Saved in this browser</small><h3>Case notes</h3><p id="messages"></p><form id="post"><input required maxlength="500" aria-label="Note" placeholder="Share a deduction"><button>Post note</button></form>'
 if(tab===5)page='<h3>Case timeline</h3><p>Earlier acts and confirmed deductions stay here when a new act opens.</p>'+r.pages.map((p,i)=>'<details class="timeline" '+(i===r.pages.length-1?'open':'')+'><summary><span>Act '+(i+1)+'</span> '+escapeText(p.name)+(p.answers?' · Confirmed':' · Active')+'</summary><p class="scene-text">'+escapeText(p.scene)+'</p><p>'+p.spots.filter(s=>s.found).flatMap(s=>s.lines).map(escapeText).join('<br>')+'</p><p class="rule">'+escapeText(p.proof||'Investigation active')+'</p>'+witnessCards(p,false)+'</details>').join('')+'<h3>The missing bell</h3>'+Object.entries(districts).map(([id,t])=>'<p>'+(JSON.parse(sessionStorage['bell'+r.code]||'[]').includes(+id)?'✓ '+t.join(' — '):'○ Interview a resident at '+t[0])+'</p>').join('')
 if(tab===1)page=tutorialInline(r)+page
 const scroll=mode==='journal'&&$('bookbody')?$('bookbody').scrollTop:0
 show('journal','<section class="book"><header class="bookhead"><div><small>Lantern Quay / Case '+(r.id+1)+'</small><h2>'+r.title+'</h2></div><div>'+evidenceLabel(r,a)+' · '+(r.points+extra)+' pts<br><progress max="'+a.evidenceTarget+'" value="'+Math.min(a.evidenceCount,a.evidenceTarget)+'"></progress></div></header><div class="tabs">'+sections.map((x,i)=>btn(x+(i===3?' '+catalog.filter(c=>collected(c.id)).length+'/100':''),()=>go(i),i===tab?'active':'')).join('')+'</div><div id="bookbody">'+page+'</div><footer>'+btn('Map',map)+btn('‹',()=>go((tab+5)%6))+btn('›',()=>go((tab+1)%6))+btn(a.answers?'Resolution':'Deduce',deduce,'hot')+'</footer></section>')
 for(const [id,fn] of buttons)$(id).onclick=fn
 if($('coach-skip-inline'))$('coach-skip-inline').onclick=()=>tutorialStop(r,'skipped')
 if($('searchbook')){
 const input=$('searchbook')
 input.oninput=()=>{query=input.value;let count=0;for(const card of document.querySelectorAll('.record')){card.hidden=!(card.getAttribute('data-search')||'').toLowerCase().includes(query.trim().toLowerCase());if(!card.hidden)count++}
 $('matches').textContent=count?count+(count===1?' result':' results'):'No matching entries. Clear the search or change filters.'}
 input.oninput()
 }
 $('bookbody').scrollTop=scroll
 if($('pad')){
 const pad=$('pad'),draft=$('post').querySelector('input'),prefix=r.code+'-'+r.seat+'-'+r.pages.length
 try{const legacy=r.code+'-'+r.pages.length+'0';if(r.solo&&!sessionStorage[prefix+'0']&&sessionStorage[legacy]){sessionStorage[prefix+'0']=sessionStorage[legacy];sessionStorage.removeItem(legacy)}}catch{};pad.value=sessionStorage[prefix+'0']||'';pad.oninput=()=>{sessionStorage[prefix+'0']=pad.value;$('saved').textContent='Saved · '+pad.value.length+' characters'}
 const scope=r
 draft.value=readNoteDraft(scope).text
 draft.oninput=()=>editNoteDraft(scope,draft.value)
 $('post').onsubmit=async e=>{
 e.preventDefault();if(room.code!==scope.code||room.seat!==scope.seat)return
 let sent
 try{sent=prepareNoteDraft(scope,draft.value)}catch{$('error').textContent='Could not prepare the note. Your draft is still here.';return}
 if(!sent)return
 const submit=$('post').querySelector('button');submit.disabled=true
 const ok=await send('note',{text:sent.text.trim(),noteId:sent.id,index:scope.pages.length-1})
 if(ok&&clearConfirmedNote(scope,sent)){
 if(room.code===scope.code&&room.seat===scope.seat&&$('post')){
 const input=$('post').querySelector('input')
 if(input.value===sent.text)input.value=''
 }
 }else if(!ok&&room.code===scope.code&&room.seat===scope.seat&&$('post'))$('error').textContent='Note is not confirmed yet. Your draft is kept; retry will not duplicate it.'
 if(submit.isConnected)submit.disabled=false
 }
 notes()
 }
}
$('quick-hint').onclick=pocketHint
$('journal').onclick=()=>{fx('paper');journal()}
$('coach-skip').onclick=()=>tutorialStop(room,'skipped')
start(send,inspect,interact)
$('online-retry').onclick=()=>retryRoomConnection()
window.addEventListener('offline',paintRoomConnection)
window.addEventListener('quay:refresh',()=>{if(!document.hidden&&!busy)void retryRoomConnection()})
window.addEventListener('online',()=>{void flushDesk();paintRoomConnection();if(room&&transportMode==='online')void retryRoomConnection()})
document.addEventListener('visibilitychange',()=>{if(!document.hidden){paintRoomConnection();if(room&&transportMode==='online'&&Date.now()-onlineLast>8500)void retryRoomConnection()}})
setInterval(paintRoomConnection,1500)
const resume=safeResume(sessionStorage.quay),online=onlineSeats.active()
if(onlineSeats.mode()==='online'&&online){transportMode='online';send('join',online)}else if(resume)send('join',resume);else{if(sessionStorage.quay)storageNotice('Saved case pointer is damaged. Data was not erased.');send('menu')}
setTimeout(pollOnline,1500)
setInterval(paintMiniMap,400)
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).catch(()=>{/* local save still works online */})
setInterval(updateTutorial,400)

const graphics=lighting()
const pref=graphics.opts
const syncLight=()=>{
 for(const b of document.querySelectorAll('[data-tier]'))b.setAttribute('aria-pressed',String(pref.mode===b.getAttribute('data-tier')))
 for(const k of ['ao','sss']){
 $(k).disabled=pref.mode==='off'
 $(k).value=Math.round(pref[k]*100);$(k+'Pct').textContent=$(k).value+'%'
 }
 $('path').textContent=pref.failed?'Basic lighting · shader unavailable':graphics.backend+' · Real-time lights · '+(pref.mode==='off'?'Basic lighting':pref.mode==='high'?'High quality':'Balanced')
 $('compare').disabled=pref.mode==='off'
}
$('light').onclick=()=>{
 show('graphics',`<small id="path"></small><h2>Lighting</h2>
 ${room?.solo&&!mapData().ride?'<div class="tiers"><button id="wait-day">Wait until 9 am</button><button id="wait-night">Wait until 9 pm</button></div>':''}
 <p>Street lamps and headlights switch on automatically. Choose the quality of extra shading below.</p>
 <div class="tiers"><button data-tier="off">Basic</button><button data-tier="balanced">Balanced</button><button data-tier="high">High</button></div>
 <label for="ao">Ambient occlusion <output id="aoPct"></output></label>
 <input type="range" min="0" max="140" step="2" id="ao">
 <label for="sss">Subsurface scattering <output id="sssPct"></output></label>
 <input type="range" min="0" max="140" step="2" id="sss">
 <div class="tiers"><button id="compare">Hold to compare</button><button id="resetGfx">Reset</button></div><button id="graphics-settings" class="settings-entry">Accessibility &amp; help</button>`)
 if($('wait-night'))for(const [id,h]of [['wait-night',21],['wait-day',9]])$(id).onclick=()=>{if(waitUntil(h))panel.close()}
 for(const b of document.querySelectorAll<HTMLButtonElement>('[data-tier]'))b.onclick=()=>{graphics.change({mode:b.dataset.tier});syncLight()}
 for(const k of ['ao','sss']){
 $(k).oninput=()=>{$(k+'Pct').textContent=$(k).value+'%';if(graphics.backend==='WebGL 2')graphics.change({[k]:Number($(k).value)/100})}
 $(k).onchange=()=>{graphics.change({[k]:Number($(k).value)/100});syncLight()}
 }
 $('resetGfx').onclick=()=>{graphics.change({mode:'off',ao:.94,sss:1});syncLight()}
 $('graphics-settings').onclick=settings
 const compare=$('compare')
 const toggle=flag=>{if(pref.compare!==flag)graphics.change({compare:flag});compare.textContent=flag?'Original lighting':'Hold to compare'}
 compare.onpointerdown=e=>{compare.setPointerCapture(e.pointerId);toggle(true)}
 compare.onlostpointercapture=compare.onblur=()=>toggle(false)
 compare.onkeydown=e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();toggle(true)}}
 compare.onkeyup=()=>toggle(false)
 syncLight()
}
panel.addEventListener('close',()=>{if(pref.compare)graphics.change({compare:false})})

// Follow the visual viewport while a phone keyboard is covering the layout.
function keyboardInset(){
 const v=window.visualViewport
 if(!v)return
 chatDrawer.style.setProperty('--drawer-height',v.height+'px')
 chatDrawer.style.setProperty('--drawer-top',v.offsetTop+'px')
}
window.visualViewport?.addEventListener('resize',keyboardInset)
window.visualViewport?.addEventListener('scroll',keyboardInset)
keyboardInset()
