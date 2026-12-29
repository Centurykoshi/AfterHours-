import {createHash} from 'node:crypto'
import {fresh,next} from '../play/career-rules.mjs'

export function validate(m){
 if(!m||typeof m.token!=='string'||!/^([a-f0-9]{64})$/.test(m.token)||!Number.isSafeInteger(m.rev)||m.rev<0||
 !Array.isArray(m.actions)||m.actions.length&&!(typeof m.receipt==='string'&&/^[a-f0-9-]{36}$/.test(m.receipt))||m.actions.length>64||!m.actions.every(a=>Array.isArray(a)&&a.length===2&&typeof a[0]==='string'&&a[0].length<16&&(a[1]===null||Number.isSafeInteger(a[1])||typeof a[1]==='string'&&a[1].length<=20)))return {ok:false,error:'Invalid career request.'}
 return {ok:true,value:m}
}
export function careers(db){
 return {async processAction(m){
  const key=createHash('sha256').update(m.token).digest('hex')
  const read=async()=> (await db.query('SELECT revision,profile FROM public.after_hours_careers WHERE owner_hash=$1',[key])).rows[0]
  let row=await read()
  if(!row){
   if(m.restore)return {missing:true}
   await db.query('INSERT INTO public.after_hours_careers(owner_hash,profile) VALUES ($1,$2::jsonb) ON CONFLICT DO NOTHING',[key,JSON.stringify(fresh())])
   row=await read()
  }
  if(!m.actions.length||row.revision!==m.rev)return row
  const s=structuredClone(row.profile)
  try{for(const [op,arg] of m.actions)next(s,op,arg)}catch{return {...row,invalid:true}}
  s.last=m.receipt
  const out=await db.query('UPDATE public.after_hours_careers SET profile=$1::jsonb,revision=revision+$2,updated_at=now() WHERE owner_hash=$3 AND revision=$4 RETURNING revision,profile',[JSON.stringify(s),m.actions.length,key,m.rev])
  return out.rows[0]||await read()
 }}
}
