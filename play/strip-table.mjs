// Portable local-only DOM; emits an attempted observation, never a guessed fact.
// No globals, desktop dependencies, artwork downloads, network, or per-frame loop.
const markTime=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')
const css=`
:host{display:block;color:#f8efdb;font:15px/1.45 system-ui;--ink:#152b30;--paper:#f0e5c9;--amber:#ffd182;--sea:#9cdbd1;--edge:#66837b}
*{box-sizing:border-box}section{background:#18363a;border:1px solid var(--edge);border-radius:14px;max-width:710px;padding:clamp(14px,3vw,28px)}header{display:flex;align-items:center;gap:12px}.folio{color:var(--amber);font:700 11px/1.4 monospace;letter-spacing:.13em;text-transform:uppercase;display:block}h2{font:600 clamp(24px,5vw,36px)/1.12 Georgia,serif;margin:0}p{margin:.5em 0 .8em}.sources{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:1em 0}.slip{padding:9px 11px;background:#24464a;border-left:3px solid var(--sea);min-width:0;font-size:13px}.slip>b{display:block;color:#f8d89a}.well{padding:12px;border-radius:7px;background:#142c2e;box-shadow:inset 0 0 0 1px #54736b}.rail{position:relative;background:#d1c6a6;color:var(--ink);border-radius:3px;padding:8px 13px 10px;margin-bottom:5px}.rail label{display:grid;grid-template-columns:1fr auto;align-items:center;font:700 12px/1.2 monospace;line-height:1.5}.rail input{width:100%;margin:0;display:block;accent-color:#9c3e24;height:27px;cursor:ew-resize}.rail label:last-of-type input{accent-color:#116858}.rail label input{grid-column:1/-1}.plot{height:170px;position:relative;isolation:isolate;background:repeating-linear-gradient(90deg,#ddd0af 0px,#ddd0af calc(5% - 1px),#b5a78a calc(5% - 1px),#b5a78a 5%);color:var(--ink);border:solid var(--paper);border-width:0 10px}.clip{position:absolute;top:0;bottom:0;width:2px;background:#994116;z-index:1;pointer-events:none}.clip.end{background:#136452}.grip{position:absolute;z-index:3;top:0;transform:translateX(-50%);width:38px;height:36px;min-height:36px;font:800 11px monospace;color:#fff;background:#843a1e;border:1px solid #fff0cb;border-radius:4px 4px 9px 9px;touch-action:none;cursor:ew-resize;padding:0;line-height:1.05}.grip.end{top:auto;bottom:0;border-radius:9px 9px 4px 4px;background:#185b4e}.grip:focus-visible{outline:3px solid #1451b0;outline-offset:1px}.grip[aria-disabled=true]{cursor:default}.grip span{display:block;pointer-events:none}.stamp{cursor:pointer;min-height:23px}.stamp[aria-pressed=true]{outline:2px solid #9a501e}.interval{position:absolute;top:0;bottom:0;background:#e7ba5460;pointer-events:none}.ticks{display:flex;justify-content:space-between;padding:2px 7px 4px;color:#332e26;background:var(--paper);font:11px monospace}.stamp{position:absolute;transform:translateX(-50%);background:#f2e9d4;color:var(--ink);font:700 11px/1.1 monospace;padding:3px 4px;border:1px solid #776d57;border-radius:3px;white-space:nowrap}.stamp[data-on=true]{outline:2px solid #9a501e}.register{background:var(--paper);color:var(--ink);border-radius:0 0 3px 3px;padding:8px 10px 10px}.register h3{margin:0 0 7px;font:700 12px/1.3 monospace;letter-spacing:.08em}.rows{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px}button{font:600 13px/1.3 system-ui;cursor:pointer;min-height:42px;padding:6px 10px;touch-action:manipulation}button:focus-visible,input:focus-visible{outline:3px solid #005ba7;outline-offset:2px}.row{font:650 13px/1.3 monospace;text-align:left;background:transparent;border:1px dashed #877c60;color:var(--ink);border-radius:2px}.row[aria-pressed=true]{background:#ebc58a;border:2px solid #7e461f}.actions{display:flex;align-items:stretch;gap:8px;margin-top:15px}.primary{border:0;border-radius:8px;background:var(--amber);color:var(--ink)}.reset{border:1px solid var(--edge);border-radius:8px;color:#fff4d8;background:transparent}.feedback{min-height:20px;color:#ffe0a3}.feedback.pass{background:#284d49;border-left:3px solid #a6d6be;padding:9px 12px;color:#f4ffe7}.locked{color:#d7e0d8}@media(max-width:440px){.sources{grid-template-columns:1fr}.rows{gap:4px}.row{font-size:12px;padding:5px}.well{padding:7px}.rail{padding:7px 8px}.stamp{font-size:9px}.plot{height:175px}}
:host{--ink:#332b20;--sea:#276057;--amber:#e2be76;--edge:#b89d71;color:var(--ink)}
section,.well,.register,.rail,.slip,.plot{color:var(--ink);background:var(--grain,none),#f4e6c8;border-color:var(--edge);border-radius:4px}
.folio,.slip>b,.feedback,.locked,.reset,.well p,.rail p{color:#713d27}
.slip,.rail,.plot{background:var(--grain,none),#fff7e1}
.primary,.feedback.pass{color:#fffbe8;background:var(--grain,none),#204c41}
button{border-radius:3px!important}

`
export function mountStripTable(host,{view,caseId,onSubmit}){
 const root=host.shadowRoot||host.attachShadow({mode:'open'});root.replaceChildren()
 const tag=(name,txt,cls)=>{const e=document.createElement(name);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e}
 const style=tag('style',css);root.append(style)
 if(!view)return {destroy(){root.replaceChildren()}}
 const section=tag('section');section.setAttribute('aria-label','Cinema access register light table');root.append(section)
 const badge=tag('span','Field work / reconstruction','folio'),title=tag('h2','The door register')
 section.append(badge,title)
 const intro=tag('p','Which pass records a trip into the office and back out between the last contact and the discovery? A door record can identify a pass, not the person carrying it.')
 section.append(intro,tag('p','Drag the two brass clips along the paper, then mark the two printed stamps. Or use the labeled controls and transcript below.'))
 const slips=tag('div',null,'sources')
 for(const doc of (view.docs||[])){const card=tag('div',null,'slip');card.append(tag('b',doc.title),document.createTextNode(doc.note));slips.append(card)}
 if(slips.children.length)section.append(slips)
 let alive=true
 const destroy=()=>{alive=false;root.replaceChildren()}
 if(!view.ready){section.append(tag('p','Collect the register and either the medical brief or both independent time records. New records are shared automatically in co-op.','locked'));return {destroy}}
 const well=tag('div',null,'well'),rail=tag('div',null,'rail'),plot=tag('div',null,'plot'),span=tag('i',null,'interval'),ticks=tag('div',null,'ticks'),reg=tag('div',null,'register'),rows=tag('div',null,'rows'),actions=tag('div',null,'actions'),message=tag('p','','feedback')
 message.setAttribute('role','status');message.setAttribute('aria-live','polite')
 const vals=view.acceptedWindow?[...view.acceptedWindow]:[view.lo,view.hi],picked=new Set(view.acceptedRows||[]),clips=[],grips=[],inputs=[],labels=[],rowButtons=new Map,stamps=new Map
 let busy=false,saved=view.recorded
 const pos=n=>100*(n-view.lo)/(view.hi-view.lo), percent=x=>x+'%'
 plot.append(span)
 for(const [i,label] of ['Last contact clip','Discovery clip'].entries()){
  const lab=tag('label'),display=tag('output'),slider=tag('input')
  slider.type='range';slider.min=view.lo;slider.max=view.hi;slider.step=1;slider.value=vals[i];slider.setAttribute('aria-label',label);lab.append(tag('span',label),display,slider);rail.append(lab)
  const line=tag('i',null,i===1?'clip end':'clip'),grip=tag('div',null,i===1?'grip end':'grip')
  grip.tabIndex=0;grip.setAttribute('role','slider');grip.setAttribute('aria-label','Move '+label+' on strip');grip.setAttribute('aria-valuemin',view.lo);grip.setAttribute('aria-valuemax',view.hi);grip.append(tag('span',i===1?'OUT':'IN'),tag('span','↔'))
  const move=(next)=>{if(busy||saved)return;vals[i]=Math.max(view.lo,Math.min(view.hi,Math.round(next)));refresh(true)}
  const fromPointer=e=>{const r=plot.getBoundingClientRect();move(view.lo+(e.clientX-r.left)/(r.width||1)*(view.hi-view.lo))}
  grip.addEventListener('pointerdown',e=>{if(busy||saved||e.button!==0)return;e.preventDefault();grip.setPointerCapture(e.pointerId);grip.focus();fromPointer(e)})
  grip.addEventListener('pointermove',e=>{if(grip.hasPointerCapture(e.pointerId))fromPointer(e)})
  grip.addEventListener('pointerup',e=>{if(grip.hasPointerCapture(e.pointerId)){fromPointer(e);grip.releasePointerCapture(e.pointerId)}})
  grip.addEventListener('keydown',e=>{const delta={ArrowLeft:-1,ArrowRight:1,ArrowDown:-1,ArrowUp:1,PageUp:5,PageDown:-5};if(Object.hasOwn(delta,e.key)){e.preventDefault();move(vals[i]+delta[e.key])}else if(e.key==='Home'||e.key==='End'){e.preventDefault();move(e.key==='Home'?view.lo:view.hi)}})
  plot.append(line,grip);clips.push(line);grips.push(grip);inputs.push(slider);labels.push(display)
  slider.addEventListener('input',()=>{vals[i]=Number(slider.value);refresh(true)})
 }
 for(const [i,row] of [...view.rows].sort((a,b)=>a.minute-b.minute).entries()){
  const label=markTime(row.minute)+' '+row.badge+' '+row.dir
  const b=tag('button',label,'row');b.type='button';rows.append(b);rowButtons.set(row.id,b)
  const stamp=tag('button',row.badge+' '+(row.dir==='IN'?'→':'←'),'stamp');stamp.type='button';stamp.setAttribute('aria-label','Mark stamp '+label);stamp.onclick=()=>b.click();stamp.style.left=percent(Math.max(8,Math.min(92,pos(row.minute))));stamp.style.top=(38+23*(i%4))+'px';plot.append(stamp);stamps.set(row.id,stamp)
  b.onclick=()=>{if(busy||saved)return;if(picked.has(row.id))picked.delete(row.id);else if(picked.size<2)picked.add(row.id);else {message.textContent='Two crossings are marked. Tap one again to lift its mark.';return}refresh(true)}
 }
 for(const n of [view.lo,Math.round((view.lo+view.hi)/2),view.hi])ticks.append(tag('span',markTime(n)))
 const test=tag('button','Record observation','primary'),reset=tag('button','Reset markings','reset');test.type=reset.type='button'
 const refresh=(edit=false)=>{
  inputs.forEach((el,i)=>{el.value=vals[i];el.disabled=busy||saved;el.setAttribute('aria-valuetext',markTime(vals[i]));labels[i].textContent=markTime(vals[i]);clips[i].style.left=percent(pos(vals[i]));grips[i].style.left='clamp(9px,'+percent(pos(vals[i]))+',calc(100% - 9px))';grips[i].setAttribute('aria-valuenow',vals[i]);grips[i].setAttribute('aria-valuetext',markTime(vals[i]));grips[i].setAttribute('aria-disabled',busy||saved)})
  span.style.left=percent(Math.min(...vals.map(pos)));span.style.width=percent(Math.abs(pos(vals[1])-pos(vals[0])))
  for(const [id,b] of rowButtons){b.setAttribute('aria-pressed',picked.has(id)+'');b.disabled=busy||saved;stamps.get(id).dataset.on=picked.has(id)+'';stamps.get(id).setAttribute('aria-pressed',picked.has(id)+'');stamps.get(id).disabled=busy||saved}
  test.disabled=busy||saved;reset.disabled=busy;reset.textContent=saved?'Try the reconstruction again':'Reset markings';test.textContent=saved?'Observation recorded':busy?'Checking the register…':'Record observation'
  if(edit){message.className='feedback';message.textContent=''}
 }
 reset.onclick=()=>{saved=false;vals[0]=view.lo;vals[1]=view.hi;picked.clear();refresh(true);message.textContent='Markings lifted. Both source records remain intact.'}
 test.onclick=async()=>{if(busy||saved)return;busy=true;refresh()
   try{const res=await onSubmit({kind:view.id,caseId,window:[...vals],rows:[...picked]});if(!alive)return
    saved=res?.ok===true;message.className=saved?'feedback pass':'feedback';message.textContent=saved?res.finding:(res?.message||'Could not record. Your markings are still here.')
   }catch{if(alive)message.textContent='Could not record. Your markings are still here; try again.'}finally{if(alive){busy=false;refresh()}}
 }
 reg.append(tag('h3','ACCESS STRIP / MARK TWO CROSSINGS'),rows);well.append(rail,plot,ticks,reg);actions.append(test,reset)
 section.append(well,actions,message);if(saved){message.className='feedback pass';message.textContent=view.finding}
 refresh();return {destroy}
}
