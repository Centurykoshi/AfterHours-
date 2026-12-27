// Local-only public preview. Every game record stays in this browser.
const prefix='after-hours.local.v1.'
export function storageNotice(message:string){
 const text='Local save: '+message
 const el=document.getElementById('local-status')
 if(el){el.textContent=text;el.hidden=false}
 const toast=document.getElementById('toast')
 if(toast)toast.textContent=text
}
function store(){return window.localStorage}
const methods={
 getItem(key:string){try{return store().getItem(prefix+'session.'+key)}catch{storageNotice('Storage is unavailable; no changes were saved.');return null}},
 setItem(key:string,value:any){try{store().setItem(prefix+'session.'+key,String(value))}catch{storageNotice('Storage is full or blocked. Your earlier saves were not cleared.');throw new Error('Local save failed')}},
 removeItem(key:string){try{store().removeItem(prefix+'session.'+key)}catch{storageNotice('Storage is blocked.');throw new Error('Local save failed')}}
}
export const durableSession:any=new Proxy(methods,{
 get(target,key){return typeof key==='string'&&!(key in target)?target.getItem(key)??undefined:Reflect.get(target,key)},
 set(target,key,value){if(typeof key==='string'&&!(key in target)){target.setItem(key,value);return true}return false}
})
export function safeResume(raw:any){
 try{const x=JSON.parse(raw||'null');return x&&typeof x==='object'&&/^[A-F0-9]{6}$/.test(x.code)&&/^[a-f0-9]{32}$/.test(x.key)?{code:x.code,key:x.key}:null}catch{return null}
}
