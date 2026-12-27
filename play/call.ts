import {identity,startRelay} from './relay.js'
// A peer can wake a sync, never supply authoritative room data.
let updates
export function notifyPartner(){
 try{if(updates?.readyState==='open')updates.send('sync')}catch{}
}
function bindChannel(channel){
 updates=channel
 let last=0
 channel.onmessage=e=>{
  if(e.data==='sync'&&updates===channel&&Date.now()-last>350){
   last=Date.now();window.dispatchEvent(new Event('quay:refresh'))
  }
 }
}
function activity(ctx,source,enabled){
 const analyser=ctx.createAnalyser()
 analyser.fftSize=512
 source.connect(analyser)
 const samples=new Float32Array(512)
 const tick=setInterval(()=>{
  if(!enabled()||ctx.state!=='running')return
  analyser.getFloatTimeDomainData(samples)
  let power=0
  for(const x of samples)power+=x*x
  if(power/samples.length>.00045)document.documentElement.dataset.speakingUntil=String(Date.now()+540)
 },110)
 return ()=>{clearInterval(tick);try{source.disconnect(analyser)}catch{}}
}

// Prefer direct audio and fall back to the room relay.
export function setupCall(room,media=navigator.mediaDevices){
 const $=id=>document.getElementById(id) as any
 const bar=$('callbar')
 if(!room||room.solo||!bar)return
 bar.hidden=$('mic').hidden=false
 let localMeter,peerMeter
 let ctx,keys,relay,useRelay=false
 const audio=document.createElement('audio')
 audio.autoplay=true;audio.setAttribute('playsinline','');audio.hidden=true
 bar.append(audio)
 let epoch=0,token='',other='',timer,stream,pc,beat=0,failedAt=0,failures=0,received=false,staleSince=0,joined=false,serial=0
 let wakeTimer=false
 function wake(){
 if(!stream||!joined||!wakeTimer)return
 clearTimeout(timer);void tick(epoch)
 }
 const status=t=>{if($('call-state').textContent===t)return;$('call-state').textContent=t;$('mic').title=t;$('mic').setAttribute('aria-label',t+' · '+$('mic').textContent)}
 const id=()=>crypto.randomUUID()
 const signal=async(op,description=null)=>{
 const response=await fetch('/api/voice',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},
 body:JSON.stringify({type:'call',code:room.code,key:room.key,op,token,to:other,description,pub:keys?.pub,relay:useRelay}),signal:AbortSignal.timeout(8500),keepalive:op==='leave'})
 if(response.status===403)throw Error('Room expired')
 if(!response.ok)throw Error('network')
 const data=await response.json()
 if(data.type!=='call')throw Error(data.message||'signaling')
 return data
 }
 function resetLink(){
 peerMeter?.();peerMeter=null;updates=null
 relay?.close();relay=null
 const link=pc;pc=null;link?.close()
 audio.srcObject=null;received=false;other='';failedAt=0;$('playpeer').hidden=true
 }
 function stop(text='Voice off'){
 epoch++;clearTimeout(timer);wakeTimer=joined=false;staleSince=serial=0
 if(token&&stream)signal('leave').catch(()=>{})
 localMeter?.();localMeter=null;resetLink();ctx?.close().catch(()=>{});ctx=keys=null;useRelay=false;$('relaycall').hidden=true;stream?.getTracks().forEach(t=>t.stop());stream=null;token='';beat=failures=0
 $('joincall').textContent='Join voice';$('mic').textContent='Voice';$('mic').dataset.state='off'
 $('mutecall').hidden=$('deafen').hidden=true;status(text)
 }
 async function hear(){
 if(!received||audio.muted)return
 const link=pc
 try{await audio.play();if(link===pc){$('playpeer').hidden=true;if(pc?.connectionState==='connected')status('Voice connected')}}
 catch{if(link===pc){$('playpeer').hidden=false;status('Tap Hear audio to enable your partner’s voice')}}
 }
 function createLink(peer,n){
 resetLink();other=peer.token
 const link=pc=new RTCPeerConnection({iceServers:[{urls:['stun:stun.l.google.com:19302','stun:stun.cloudflare.com:3478']}]})
 if(link.createDataChannel){
  if(room.seat===0)bindChannel(link.createDataChannel('case-updates'))
  else link.ondatachannel=e=>{if(pc===link&&e.channel.label==='case-updates')bindChannel(e.channel)}
 }
 link.ontrack=e=>{
 if(pc!==link)return
 audio.srcObject=e.streams[0]||new MediaStream([e.track]);received=true;hear()
 try{peerMeter?.();peerMeter=activity(ctx,ctx.createMediaStreamSource(audio.srcObject),()=>!audio.muted)}catch{}
 e.track.onunmute=()=>{if(pc===link)hear()}
 }
 link.onconnectionstatechange=()=>{
 if(pc!==link||epoch!==n)return
 const state=link.connectionState
 if(state==='connected'){failedAt=0;status('Voice connected');hear()}
 if(state==='disconnected'||state==='failed'){failedAt||=Date.now();status('Reconnecting voice…')}
 }
 stream.getAudioTracks().forEach(t=>link.addTrack(t,stream))
 status('Connecting voice…');failedAt=Date.now()
 return link
 }
 async function tick(n,op='read'){
 if(n!==epoch||!stream)return
 wakeTimer=false
 let next='read'
 try{
 const write=op==='join'||Date.now()-beat>4800
 const {peer,stale}=await signal(op==='join'?'join':write?'beat':'read',pc?.localDescription)
 if(n!==epoch)return
 if(write){beat=Date.now();joined=true}
 // A missed heartbeat can coexist with a healthy WebRTC media stream.
 // A real leave deletes the row and must take effect immediately.
 if(pc?.connectionState==='connected')failedAt=0
 if(!stale)staleSince=0
 if(stale&&(pc||relay)&&Date.now()-(staleSince||=Date.now())<15000){
 status('Checking partner connection…')
 }else
 if(!peer){
 if(pc||relay)resetLink()
 status('Waiting for partner to join voice')
 }else{
 if((useRelay||peer.relay||failedAt&&Date.now()-failedAt>9000)&&peer.pub&&keys){
 if(!relay||other!==peer.token){
 resetLink();useRelay=true;other=peer.token;status('Switching to encrypted relay…')
 await signal('beat')
 if(n!==epoch)return
 const endpoint=async frames=>{
 const res=await fetch('/api/voice',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:'call',op:'frames',code:room.code,key:room.key,token,to:other,frames}),signal:AbortSignal.timeout(3000)})
 const data=await res.json()
 if(!data.frames)throw Error('Voice unavailable')
 return data.frames
 }
 const nextRelay=await startRelay(ctx,stream,keys.privateKey,peer.pub,endpoint,text=>{if(n===epoch){status(text);$('playpeer').hidden=ctx.state==='running'}},()=>++serial)
 if(n!==epoch){nextRelay.close();return}
 relay=nextRelay;relay.mute(!stream.getAudioTracks()[0].enabled);relay.deafen(audio.muted)
 $('relaycall').hidden=true
 }
 }else{
 if(peer.token!==other||!pc)createLink(peer,n)
 const link=pc
 const offer=peer.to===token&&peer.description?.type==='offer'
 if(!link.localDescription&&(room.seat===0||offer)){
 if(room.seat===1)await link.setRemoteDescription(peer.description)
 await link.setLocalDescription(room.seat===0?await link.createOffer():await link.createAnswer())
 // Include all gathered candidates with the description, then refresh on heartbeat.
 if(link.iceGatheringState!=='complete')await new Promise<void>(done=>{
 const finish=()=>{clearTimeout(timeout);link.onicegatheringstatechange=null;done()}
 const timeout=setTimeout(finish,3600)
 link.onicegatheringstatechange=()=>{if(link.iceGatheringState==='complete')finish()}
 })
 if(n!==epoch||pc!==link)return
 await signal('beat',link.localDescription);if(n!==epoch)return;beat=Date.now()
 }else if(room.seat===0&&peer.to===token&&peer.description?.type==='answer'&&!link.remoteDescription){
 await link.setRemoteDescription(peer.description)
 }
 if(n!==epoch)return
 if(failedAt&&Date.now()-failedAt>22000){
 if(room.seat===0){resetLink();token=id();next='join'}
 status('Direct connection unavailable. Retrying…')
 }else if(link.connectionState==='connected'&&$('playpeer').hidden)status('Voice connected')
 }
 }
 failures=0
 }catch(e){
 if(n!==epoch)return
 if(e.message==='Room expired')return stop('Room expired. Reopen the case to join voice.')
 failures=Math.min(5,failures+1)
 if(e.message==='Call changed')return stop('Voice opened on another tab.')
 status('Reconnecting voice…')
 if(!joined)next='join'
 }
 if(n===epoch){
 const delay=failures?Math.min(8000,500*2**failures):next==='join'?900:(relay||pc?.connectionState==='connected')?2200:1100
 wakeTimer=true;timer=setTimeout(()=>tick(n,next),delay)
 }
 }
 const toggleMute=()=>{
 if(!stream)return
 const t=stream.getAudioTracks()[0];t.enabled=!t.enabled;relay?.mute(!t.enabled)
 $('mutecall').textContent=t.enabled?'Mute':'Unmute'
 $('mic').textContent=t.enabled?'Mic on':'Muted';$('mic').dataset.state=t.enabled?'live':'muted'
 $('mic').setAttribute('aria-label',t.enabled?'Mute microphone':'Unmute microphone')
 }
 $('mic').onclick=()=>{if(stream)toggleMute();else $('room-chat').click()}
 $('joincall').onclick=async()=>{
 if(stream||token)return stop()
 if(!isSecureContext||!media?.getUserMedia)return status('Open the game directly in an HTTPS browser tab for microphone access.')
 if(!window.RTCPeerConnection)return status('Voice requires a browser with WebRTC support.')
 const n=++epoch
 token=id();status('Allow microphone access');$('joincall').textContent='Cancel'
 // Prime the output during the user's tap for mobile autoplay policies.
 try{
 ctx=new AudioContext();ctx.resume().catch(()=>{});audio.play().catch(()=>{})
 const mic=await media.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false})
 if(n!==epoch){mic.getTracks().forEach(t=>t.stop());return}
 stream=mic;audio.muted=false
 try{localMeter=activity(ctx,ctx.createMediaStreamSource(mic),()=>mic.getAudioTracks()[0]?.enabled)}catch{}
 const pair=await identity().catch(()=>null);if(n!==epoch)return;keys=pair;$('relaycall').hidden=!keys
 $('joincall').textContent='Leave voice';$('mic').textContent='Mic on';$('mic').dataset.state='live'
 $('mutecall').hidden=$('deafen').hidden=false;$('mutecall').textContent='Mute';$('deafen').textContent='Deafen'
 stream.getAudioTracks()[0].onended=()=>{if(n===epoch)stop('Microphone disconnected. Join again.')}
 status('Joining voice…');tick(n,'join')
 }catch(e){if(n===epoch)stop(e.name==='NotAllowedError'?'Allow microphone access in site settings, then rejoin in a full browser tab.':e.name==='NotFoundError'?'No microphone found. Connect one and rejoin.':'Microphone busy. Close other audio apps and rejoin.')}
 }
 $('mutecall').onclick=toggleMute
 $('relaycall').onclick=()=>{useRelay=true;status('Requesting encrypted relay…');beat=0;wake()}
 $('playpeer').onclick=()=>{ctx?.resume().catch(()=>{});hear()}
 $('deafen').onclick=()=>{audio.muted=!audio.muted;relay?.deafen(audio.muted);if(!audio.muted)hear();$('deafen').textContent=audio.muted?'Hear partner':'Deafen'}
 window.addEventListener('online',wake)
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&stream){ctx?.resume().catch(()=>{});hear();wake()}})
 window.addEventListener('pagehide',()=>stop())
}
