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
 if(!enabled)return
 context??=new AudioContext()
 if(context.state==='suspended')context.resume()
 if(track.paused)track.play().catch(()=>{})
 started=true
}
control.onclick=()=>{
 enabled=!enabled;localStorage.sound=enabled?'on':'off';label()
 if(enabled)begin()
 else{track.pause();door.pause();context?.suspend()}
}
document.addEventListener('pointerdown',()=>{if(enabled&&!context)begin()},{capture:true})
document.addEventListener('keydown',()=>{if(enabled&&!context)begin()},{capture:true})
document.addEventListener('click',e=>{if(!control.contains(e.target as Node))begin()})
document.addEventListener('visibilitychange',()=>{if(document.hidden)track.pause();else if(started&&enabled)begin()})
function ping(hz,offset,span){
 const t=context.currentTime+offset,o=context.createOscillator(),g=context.createGain()
 o.frequency.value=hz;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.075,t+.009);g.gain.exponentialRampToValueAtTime(.0001,t+span)
 o.connect(g).connect(context.destination);o.start(t);o.stop(t+span)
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
  source.connect(filter).connect(gain).connect(context.destination);source.start(at,Math.random()*.04,duration)
 }
 if(kind==='stamp'){stroke(0,.115,420,100,.58);stroke(.012,.068,1450,420,.12);return}
 if(kind==='pencil'){for(const i of [0,1,2])stroke(i*.074,.059,2700+i*300,1300,.075);return}
 stroke(0,.18,780,3900,.17);stroke(.066,.22,3800,670,.12)
}

let last=0
function emitCue(kind:string){try{document.dispatchEvent(new CustomEvent('quay:cue',{detail:kind}))}catch{}}
export function fx(kind:string){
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
 if(foot&&t-last<.31)return
 if(foot)last=t
 const dur=foot?.115:.25,buf=context.createBuffer(1,Math.floor(context.sampleRate*dur),context.sampleRate),data=buf.getChannelData(0)
 for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*(foot?.5:.065)*Math.pow(1-i/data.length,2)
 const s=context.createBufferSource(),f=context.createBiquadFilter()
 s.buffer=buf;f.type=foot?'lowpass':'bandpass';f.frequency.value=foot?380+Math.random()*120:2600
 f.frequency.exponentialRampToValueAtTime(foot?95:710,t+dur);s.connect(f).connect(context.destination);s.start()
}
const station=new Audio('/broadcast.mp3')
station.volume=.84
export function tune(){
 if(!enabled){control.click()}
 if(station.paused){station.currentTime=0;track.volume=.045;station.play().catch(()=>track.volume=.21)}
 else{station.pause();track.volume=.21}
}
station.onended=()=>track.volume=.21
control.addEventListener('click',()=>{if(!enabled){station.pause();track.volume=.21}})
let motor,level
export function engine(rpm){
 if(!context)return
 if(!motor){
 motor=context.createOscillator();motor.type='triangle';level=context.createGain();level.gain.value=0;motor.connect(level).connect(context.destination);motor.start()
 }
 level.gain.setTargetAtTime(rpm<0||!enabled?0:.042,context.currentTime,.06)
 motor.frequency.setTargetAtTime(45+Math.max(0,rpm)*3,context.currentTime,.09)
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
 src.connect(filter).connect(context.destination);src.start(now+at)
 }
 burst(0,.42,175,Math.min(1,power*.07));burst(.03,.23,880,.38)
 if(glass)for(let j=0;j<16;j++){burst(.016*j,.125,2800+Math.random()*5600,.44);if(j%3===0)ping(1800+Math.random()*5000,.02*j,.16)}
}
