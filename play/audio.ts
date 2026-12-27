let context,enabled=localStorage.sound!=='off',started=false
const track=new Audio('/quay.mp3')
track.loop=true;track.volume=.21;track.preload='none'
const door=new Audio('/door.mp3');door.volume=.6
const control=document.getElementById('sound')
function label(){
 control.setAttribute('aria-pressed',String(enabled))
 control.title=enabled?'Mute audio':'Enable audio'
 control.setAttribute('aria-label',control.title)
}
label()
function begin(){
 if(!enabled||document.hidden)return
 if(!context){
  window.speechSynthesis?.getVoices?.()
  if(typeof AudioContext==='undefined')return
  context=new AudioContext()
  mix=context.createGain();mix.connect(context.destination)
 }
 if(context.state!=='running')context.resume().catch(()=>{})
 if(track.paused)track.play().catch(()=>{})
 started=true
}
control.onclick=()=>{
 enabled=!enabled;localStorage.sound=enabled?'on':'off';label()
 if(enabled)begin()
 else{stopReading();radioResume=false;track.pause();door.pause();context?.suspend().catch(()=>{})}
}
document.addEventListener('pointerdown',()=>{if(enabled&&context?.state!=='running')begin()},{capture:true})
document.addEventListener('keydown',()=>{if(enabled&&context?.state!=='running')begin()},{capture:true})
document.addEventListener('click',e=>{if(!control.contains(e.target as Node))begin()})
document.addEventListener('visibilitychange',()=>{if(document.hidden){
 stopReading();radioResume=!station.paused;station.pause();track.pause();door.pause();context?.suspend().catch(()=>{})
 }else if(started&&enabled){begin();if(radioResume)station.play().catch(()=>track.volume=.21);radioResume=false}})
function ping(hz,offset,span){
 const t=context.currentTime+offset,o=context.createOscillator(),g=context.createGain()
 o.frequency.value=hz;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.075,t+.009);g.gain.exponentialRampToValueAtTime(.0001,t+span)
 o.connect(g).connect(mix);o.start(t);o.stop(t+span)
}
// A single reusable noise sample, shaped differently for paper, pencil and stamp.
let paperBuffer,lastPaper=-1
function stationery(kind){
 const now=context.currentTime
 if(now-lastPaper<.06)return
 lastPaper=now
 if(!paperBuffer){
  paperBuffer=context.createBuffer(1,Math.ceil(context.sampleRate*.36),context.sampleRate)
  const samples=paperBuffer.getChannelData(0)
  for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1
 }
 function stroke(delay,duration,from,to,volume){
  const source=context.createBufferSource(),filter=context.createBiquadFilter(),gain=context.createGain(),at=now+delay
  source.buffer=paperBuffer;filter.type='bandpass';filter.Q.value=.85
  filter.frequency.setValueAtTime(from,at);filter.frequency.exponentialRampToValueAtTime(to,at+duration)
  gain.gain.setValueAtTime(.0001,at);gain.gain.linearRampToValueAtTime(volume,at+duration*.16);gain.gain.exponentialRampToValueAtTime(.0001,at+duration)
  source.connect(filter).connect(gain).connect(mix);source.start(at,Math.random()*.04,duration)
 }
 if(kind==='stamp'){stroke(0,.115,420,100,.58);stroke(.012,.068,1450,420,.12);return}
 if(kind==='pencil'){for(const i of [0,1,2])stroke(i*.074,.059,2700+i*300,1300,.075);return}
 stroke(0,.18,780,3900,.17);stroke(.066,.22,3800,670,.12)
}

let last=0
function emitCue(kind:string){try{document.dispatchEvent(new CustomEvent('quay:cue',{detail:kind}))}catch{}}
export function fx(kind:string,indoors=false,running=false){
 if(!['step','door','find','solve','paper','stamp','pencil'].includes(kind))return effect(kind)
 if(['door','find','solve','paper','pencil','stamp'].includes(kind))emitCue(kind)
 if(!enabled||!context||document.hidden)return
 if(['paper','pencil','stamp'].includes(kind))return stationery(kind)
 if(kind==='door'){door.currentTime=0;door.play().catch(()=>{});return}
 if(kind==='find'||kind==='solve'){
 stationery('stamp')
 const notes=kind==='find'?[740,988]:[523,659,784,1046]
 notes.forEach((n,i)=>ping(n,i*.105,.58));return
 }
 const t=context.currentTime,foot=kind==='step'
 if(foot&&t-last<(running?.205:.31))return
 if(foot){last=t;if(indoors)sweep(250,104,.091,.052);else sweep(2700,900,.095,.055,.02,true)}
 const dur=foot?.115:.25,buf=context.createBuffer(1,Math.floor(context.sampleRate*dur),context.sampleRate),data=buf.getChannelData(0)
 for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*(foot?.5:.065)*Math.pow(1-i/data.length,2)
 const s=context.createBufferSource(),f=context.createBiquadFilter()
 s.buffer=buf;f.type=foot?'lowpass':'bandpass';f.frequency.value=foot?380+Math.random()*120:2600
 f.frequency.exponentialRampToValueAtTime(foot?95:710,t+dur);s.connect(f).connect(mix);s.start()
}
const station=new Audio('/broadcast.mp3')
station.volume=.84
export function tune(){
 stopReading()
 if(!enabled){control.click()}
 effect('radio')
 if(station.paused){station.currentTime=0;track.volume=.045;station.play().catch(()=>track.volume=.21)}
 else{station.pause();track.volume=.21}
}
station.onended=()=>track.volume=.21
control.addEventListener('click',()=>{if(!enabled){station.pause();track.volume=.21}})
let motor,level
export function engine(rpm,bike=false){
 if(!context)return
 if(!motor){
 motor=context.createOscillator();motor.type='triangle';level=context.createGain();level.gain.value=0;motor.connect(level).connect(mix);motor.start()
 }
 level.gain.setTargetAtTime(rpm<0||!enabled?0:.042,context.currentTime,.06)
 motor.frequency.setTargetAtTime((bike?82:45)+Math.max(0,rpm)*(bike?6:3),context.currentTime,.09)
}
export function crash(power,glass){
 emitCue(glass?'glass':'crash')
 if(!enabled||!context||document.hidden)return
 const now=context.currentTime
 const burst=(at,dur,freq,amp)=>{
 const n=context.createBuffer(1,Math.ceil(context.sampleRate*dur),context.sampleRate),d=n.getChannelData(0)
 for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*(1-i/d.length)**3*amp
 const src=context.createBufferSource(),filter=context.createBiquadFilter()
 src.buffer=n;filter.type='bandpass';filter.frequency.value=freq;filter.Q.value=freq>1300?2:.54
 src.connect(filter).connect(mix);src.start(now+at)
 }
 burst(0,.42,175,Math.min(1,power*.07));burst(.03,.23,880,.38)
 if(glass)clip('glass',.82)
 if(glass)for(let j=0;j<6;j++){burst(.016*j,.125,2800+Math.random()*5600,.44);if(j%3===0)ping(1800+Math.random()*5000,.02*j,.16)}
}

// Decode once, then reuse a buffer across one-shots and distance-based loops.
const bank=new Map(), beds=new Map(), cooldowns=new Map()
let mix,sceneAt=-1,radioResume=false
function sample(name){
 if(!bank.has(name))bank.set(name,fetch('/sfx/'+name+'.mp3').then(r=>{
  if(!r.ok)throw Error('Missing effect')
  return r.arrayBuffer()
 }).then(bytes=>context.decodeAudioData(bytes)).catch(()=>{bank.delete(name);return null}))
 return bank.get(name)
}
function ready(){return enabled&&context&&!document.hidden}
function clip(name,volume){
 const at=context.currentTime
 sample(name).then(buffer=>{
  if(!buffer||!ready()||context.currentTime-at>1.5)return
  const src=context.createBufferSource(),g=context.createGain()
  src.buffer=buffer;src.playbackRate.value=.96+.08*Math.random()
  g.gain.value=volume;src.connect(g).connect(mix);src.start()
 })
}
function bed(name,volume){
 let state=beds.get(name)
 if(!state){
  if(!volume)return
  state={volume};beds.set(name,state)
  sample(name).then(buffer=>{
   if(!buffer){beds.delete(name);return}
   const src=context.createBufferSource(),gain=context.createGain()
   state.gain=gain.gain;gain.gain.value=0;src.buffer=buffer;src.loop=true
   src.connect(gain).connect(mix);src.start()
   gain.gain.setTargetAtTime(state.volume,context.currentTime,.5)
  })
 }else if(Math.abs(state.volume-volume)>.003||(!volume&&state.volume)){
  state.volume=volume;state.gain?.setTargetAtTime(volume,context.currentTime,.36)
 }
}
export function surroundings(outside,night,water,traffic){
 if(!ready()||context.currentTime<sceneAt)return
 sceneAt=context.currentTime+.18
 const mic=document.getElementById('mic')?.dataset?.state
 const call=document.documentElement?.dataset?.recording==='on'||!!reading||mic==='live'||mic==='muted'
 mix.gain.setTargetAtTime(call?.46:station.paused?1:.55,context.currentTime,.1)
 track.volume=(station.paused?.21:.045)*(call?.36:1)
 station.volume=call?.33:.84
 door.volume=call?.28:.6
 bed('birds',outside&&!night?.12:0)
 bed('night',outside&&night?.10:0)
 bed('water',outside?water*.22:0)
 if(outside&&traffic>0)effect('passing',traffic)
}
function sweep(from,to,seconds,volume,delay=0,noise=false){
 const t=context.currentTime+delay,end=t+seconds,g=context.createGain()
 let src
 if(noise){
  src=context.createBufferSource()
  if(!air){
   air=context.createBuffer(1,context.sampleRate,context.sampleRate)
   const pcm=air.getChannelData(0)
   for(let i=0;i<pcm.length;i++)pcm[i]=Math.random()*2-1
  }
  src.buffer=air;src.loop=true
  const f=context.createBiquadFilter();f.type='bandpass';f.Q.value=1.6
  f.frequency.setValueAtTime(from,t);f.frequency.exponentialRampToValueAtTime(to,end)
  src.connect(f).connect(g)
 }else{
  src=context.createOscillator();src.type='triangle'
  src.frequency.setValueAtTime(from,t);src.frequency.exponentialRampToValueAtTime(to,end)
  src.connect(g)
 }
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(volume,t+Math.min(.08,seconds*.18))
 g.gain.exponentialRampToValueAtTime(.0001,end)
 g.connect(mix);src.start(t);src.stop(end)
}
let air
function effect(kind,strength=1){
 if(!ready()){if(!document.hidden&&kind!=='passing')emitCue(kind);return}
 const t=context.currentTime
 if(t<(cooldowns.get(kind)||0))return
 cooldowns.set(kind,t+({passing:3.1,skid:1.2,rock:.32,cat:.8,dog:.9,chat:.45,horn:.55}[kind]||.11))
 const hiss=(a,b,d,v,dt=0)=>sweep(a,b,d,v,dt,true)
 switch(kind){
 case 'cat':case 'dog':case 'park':case 'bike':clip(kind,.52);break
 case 'start':clip('park',.38);sweep(42,128,.72,.12,.22);hiss(470,120,.47,.24,.16);break
 case 'stand':hiss(3100,720,.23,.3);sweep(820,290,.09,.045,.07);break
 case 'passing':hiss(640,180,1.6,.25*strength);sweep(126,68,1.5,.052*strength);break
 case 'skid':hiss(2600,660,.49,.19);sweep(1040,460,.36,.023);break
 case 'horn':for(const n of [354,446])sweep(n,n*.99,.36,.066);break
 case 'rock':hiss(890,220,.12,.28);hiss(1440,580,.12,.19,.094);break
 case 'bath':hiss(2700,930,1.7,.12);clip('water',.29);break
 case 'brush':for(let i=0;i<7;i++)hiss(i%2?2400:4700,i%2?4700:2400,.16,.14,.13*i);break
 case 'sleep':hiss(810,230,.92,.14);sweep(106,61,.7,.027,.24);break
 case 'repair':for(let i=0;i<3;i++){hiss(2600,490,.11,.25,i*.16);sweep(1150,820,.12,.035,i*.16)}break
 case 'radio':hiss(4900,400,.27,.13);sweep(1740,750,.06,.031);break
 case 'chat':sweep(490,810,.13,.053);sweep(850,1040,.14,.042,.09);break
 case 'pin':sweep(870,220,.1,.09);hiss(900,380,.08,.16);break
 case 'ring':for(let i=0;i<2;i++)for(let j=0;j<9;j++)sweep(j%2?1470:1170,1060,.096,.043,i*.75+j*.046);break
 case 'talk':hiss(560,230,.13,.11);sweep(320,480,.088,.022);break
 default:return
 }
 if(kind!=='passing')emitCue(kind)
}

// Read the current game text on the device. Never pass player chat or microphone audio.
let reading=null
export function stopReading(){
 if(!reading)return
 const old=reading;reading=null
 window.speechSynthesis.cancel()
 old.done()
}
export function readAloud(text,done,speaker=''){
 stopReading()
 if(!enabled||document.hidden||!window.speechSynthesis||!window.SpeechSynthesisUtterance)return false
 const available=window.speechSynthesis.getVoices()
 const voices=available.filter(v=>v.localService&&/^en(?:[-_]|$)/i.test(v.lang)).sort((a,b)=>a.name.localeCompare(b.name))
 if(available.length&&!voices.length)return false
 let seed=0
 for(const c of speaker.split(' · ')[0])seed=(Math.imul(seed,31)+c.charCodeAt(0))>>>0
 const voice=voices.length?voices[seed%voices.length]:null
 const line=new window.SpeechSynthesisUtterance(text)
 if(voice)line.voice=voice
 line.lang=voice?.lang||'en-US'
 line.rate=speaker ? .91+(seed%9)*.014 : .96
 line.pitch=speaker ? .9+((seed>>>3)%11)*.02 : 1
 line.volume=.85
 reading={line,done}
 line.onend=line.onerror=()=>{if(reading?.line===line){reading=null;done()}}
 try{window.speechSynthesis.speak(line)}catch{reading=null;return false}
 return true
}
