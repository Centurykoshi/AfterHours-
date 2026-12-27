// Original noncommercial voice performances generated with elevenlabs.io.
import {stopReading} from './audio.js'
import {cues,files} from './voice-index.js'

let current=null,lastNotice='',nextNotice=0
export function stopRecording(buttonOnly=false){
 if(buttonOnly===true&&!current?.button)return
 const old=current
 if(!old)return
 current=null
 old.clip.pause()
 old.clip.removeAttribute('src')
 if(old.button)old.button.textContent=old.label
 document.documentElement.removeAttribute('data-recording')
}
function play(id,button=null,automatic=false,fallback=null){
 if(document.hidden||!files.includes(id))return
 if(button&&current?.button===button){stopRecording();return}
 const sound=document.getElementById('sound')
 if(sound.getAttribute('aria-pressed')==='false'){
  if(!button||automatic)return
  sound.click()
 }
 stopReading();stopRecording()
 const clip=new Audio('/voices/'+id+'.mp3')
 const entry=current={clip,button,label:button?.dataset.label}
 document.documentElement.setAttribute('data-recording','on')
 if(button)button.textContent='Stop voice'
 clip.volume=document.documentElement.dataset?.ducked==='yes'?.22:.92
 const finish=()=>{if(current===entry)stopRecording()}
 const fail=error=>{
  if(current!==entry)return
  finish()
  if(error?.name==='NotAllowedError')return
  if(automatic&&fallback)fallback()
  else if(button)button.textContent='Retry recording'
 }
 clip.onended=finish;clip.onerror=fail
 clip.play().catch(fail)
}
export function voiceButton(parent,id,label='Listen',automatic=false,fallback=null){
 if(!parent||!files.includes(id))return false
 const button=document.createElement('button')
 button.type='button';button.className='listen-line';button.title='Recorded voice · elevenlabs.io'
 button.dataset.label=label;button.textContent=label
 button.onclick=()=>play(id,button)
 parent.append(button)
 if(automatic&&localStorage['quay.autoDialogue']!=='no'&&localStorage.sound!=='off')play(id,button,true,fallback)
 return true
}
export function recordedLine(parent,line,automatic=false,fallback=null){
 return Object.hasOwn(cues,line)&&voiceButton(parent,cues[line],'Listen',automatic,fallback)
}
export function announce(text){
 if(current||document.hidden||localStorage['quay.spokenCues']==='no')return
 const id=cues[text]
 if(typeof id!=='string'||!id.startsWith('ui_'))return
 const now=Date.now()
 if(lastNotice===id&&now<nextNotice)return
 lastNotice=id;nextNotice=now+7000
 play(id)
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopRecording()})
document.getElementById('sound').addEventListener('click',stopRecording)
window.addEventListener('pagehide',stopRecording)

document.addEventListener('quay:duck',e=>{if(current)current.clip.volume=e.detail?.22:.92})
