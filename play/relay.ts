// Short, independently encrypted audio frames for pairs without a direct ICE route.
// Private keys live for one call only. The server sees ciphertext and public keys.
const encode=data=>btoa(String.fromCharCode(...new Uint8Array(data)))
const decode=s=>Uint8Array.from(atob(s),ch=>ch.charCodeAt(0))
export async function identity(){
 const keys=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},false,['deriveKey'])
 return {privateKey:keys.privateKey,pub:encode(await crypto.subtle.exportKey('raw',keys.publicKey))}
}
const rate=8000,length=2400
export async function startRelay(ctx,stream,privateKey,pub,exchange,report,nextSerial){
 const peer=await crypto.subtle.importKey('raw',decode(pub),{name:'ECDH',namedCurve:'P-256'},false,[])
 const secret=await crypto.subtle.deriveKey({name:'ECDH',public:peer},privateKey,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
 const output=ctx.createGain()
 output.connect(ctx.destination)
 const input=ctx.createMediaStreamSource(stream)
 const tap=ctx.createScriptProcessor(2048,1,1)
 input.connect(tap);tap.connect(ctx.destination)
 let last=0,nextAt=0,seq=0,closed=false,muted=false,deaf=false,failures=0
 let previous=[],frame=new Uint8Array(length),i=0,phase=0,sum=0,count=0,pending=0
 async function send(data){
  if(closed||pending>=3)return
  pending++
  const serial=nextSerial?nextSerial():++seq
  try{
   const iv=crypto.getRandomValues(new Uint8Array(12))
   const payload=await crypto.subtle.encrypt({name:'AES-GCM',iv},secret,data)
   const current={seq:serial,nonce:encode(iv),data:encode(payload)}
   if(closed)return
   // Include the preceding 600 ms so a slow poll can recover missed speech.
   const recent=[...previous,current].sort((a,b)=>a.seq-b.seq)
   previous=recent.slice(-2)
   const packets=await exchange(recent)
   if(closed)return
   failures=0
   for(const p of packets){
    if(p.seq<=last)continue
    const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(p.nonce)},secret,decode(p.data))
    if(p.seq<=last||closed)continue
    last=p.seq
    report(ctx.state==='running'?'Voice connected · Relay':'Tap Hear audio to resume')
    if(deaf)continue
    const pcm=new Uint8Array(raw),buffer=ctx.createBuffer(1,pcm.length,rate),floats=buffer.getChannelData(0)
    for(let j=0;j<pcm.length;j++){
     const v=(pcm[j]-128)/127
     floats[j]=Math.sign(v)*Math.expm1(Math.abs(v)*Math.log(256))/255
    }
    if(floats.some(v=>Math.abs(v)>.075))document.documentElement.dataset.speakingUntil=String(Date.now()+650)
    const source=ctx.createBufferSource();source.buffer=buffer;source.connect(output)
    if(nextAt<ctx.currentTime||nextAt>ctx.currentTime+.85)nextAt=ctx.currentTime+.07
    source.start(nextAt);nextAt+=buffer.duration
   }
  }catch{if(!closed&&++failures>3)report('Voice relay interrupted · retrying')}
  finally{pending--}
 }
 tap.onaudioprocess=e=>{
 const samples=e.inputBuffer.getChannelData(0)
 for(let j=0;j<samples.length;j++){
  sum+=samples[j];count++;phase+=rate
  if(phase<ctx.sampleRate)continue
  phase-=ctx.sampleRate
  const v=muted?0:Math.max(-1,Math.min(1,sum/count))
  sum=count=0
  frame[i++]=128+Math.round(Math.sign(v)*127*Math.log1p(255*Math.abs(v))/Math.log(256))
  if(i===length){void send(frame);frame=new Uint8Array(length);i=0}
 }
 }
 return {mute(v){muted=v;if(v){frame.fill(128);previous=[]}},deafen(v){deaf=v;output.gain.value=v?0:1},close(){closed=true;tap.onaudioprocess=null;tap.disconnect();input.disconnect();output.disconnect()}}
}
