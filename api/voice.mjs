import {postgresUrl} from '../server/postgres-url.mjs'
import pg from 'pg'
import {createHash} from 'node:crypto'
let pool,ready
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store, private'}})
const fail=(message='Call unavailable',status=400)=>reply({type:'error',message},status)
const id=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{16,48}$/.test(x)
const validFrame=f=>Number.isSafeInteger(f?.seq)&&f.seq>0&&typeof f.data==='string'&&f.data.length===3224&&typeof f.nonce==='string'&&f.nonce.length===16
const schema=`CREATE TABLE IF NOT EXISTS after_hours_voice (
 room varchar(6) REFERENCES after_hours_rooms(code) ON DELETE CASCADE,
 seat smallint, token text NOT NULL, peer jsonb NOT NULL, seen timestamptz NOT NULL,
 recipient text, frames jsonb, seq bigint DEFAULT 0, sent timestamptz, PRIMARY KEY(room,seat))`
async function voice(request){
 if(request.method!=='POST'||!request.headers.get('content-type')?.startsWith('application/json'))return fail()
 if(request.headers.get('sec-fetch-site')==='cross-site')return fail()
 if(Number(request.headers.get('content-length'))>18000)return fail()
 const body=await request.text()
 if(body.length>18000)return fail()
 const m=JSON.parse(body)
 if(m?.type!=='call'||!id(m.token)||!id(m.key)||!/^\w{6}$/.test(m.code)||!['join','beat','leave','read','frames'].includes(m.op))return fail()
 if(!process.env.DATABASE_URL)return fail('Voice offline',503)
 pool??=new pg.Pool({connectionString:postgresUrl(process.env.DATABASE_URL),max:3,idleTimeoutMillis:10000,connectionTimeoutMillis:6000}).on('error',()=>{})
 const q=(sql,args)=>pool.query(sql,args)
 const digest=createHash('sha256').update(m.key).digest('hex')
 const auth=await q(`SELECT CASE WHEN state->'keys'->>0=$2 THEN 0 WHEN state->'keys'->>1=$2 THEN 1 END AS seat
 FROM after_hours_rooms WHERE code=$1 AND expires_at>now() AND state->>'solo'='false'`,[m.code,digest])
 const i=auth.rows[0]?.seat
 if(i!==0&&i!==1)return fail('Room expired',403)
 if(m.op==='join'){
  if(!ready){
   // Only record the provider after authenticating a real database-backed seat.
   const neon=new URL(process.env.DATABASE_URL).hostname.endsWith('.neon.tech')
   console.info(neon?'Voice storage connected to Neon':'Voice storage connected to PostgreSQL')
  }
  ready??=q(schema).catch(e=>{ready=null;throw e})
  await ready
  await q("DELETE FROM after_hours_voice WHERE seen<now()-interval '5 minutes'")
 }
 const args=[m.code,i,m.token]
 if(m.op==='leave'){
  await q('DELETE FROM after_hours_voice WHERE room=$1 AND seat=$2 AND token=$3',args)
  return reply({type:'call',peer:null})
 }
 if(m.op==='frames'){
  if(!id(m.to)||!Array.isArray(m.frames)||!m.frames.length||m.frames.length>3||!m.frames.every(validFrame))return fail()
  const result=await q(`WITH participant AS (
    SELECT token,frames,sent,recipient FROM after_hours_voice WHERE room=$1 AND seat<>$2 AND token=$4 AND seen>now()-interval '60 seconds'
   ), sent_packet AS (
    UPDATE after_hours_voice SET recipient=$4,frames=$5,seq=$6,sent=now()
    WHERE room=$1 AND seat=$2 AND token=$3 AND peer->>'relay'='true' AND seen>now()-interval '60 seconds'
    AND (recipient IS DISTINCT FROM $4 OR seq<$6) AND EXISTS(SELECT 1 FROM participant) RETURNING seat
   ) SELECT frames FROM participant WHERE EXISTS (SELECT 1 FROM sent_packet) AND recipient=$3 AND sent>now()-interval '2200 milliseconds'`,
   [...args,m.to,JSON.stringify(m.frames),m.frames.at(-1).seq])
  return reply({type:'call',frames:result.rows[0]?.frames||[]})
 }
 if(m.op==='beat'||m.op==='join'){
  const d=m.description
  if(d&&(d.type!==(i?'answer':'offer')||typeof d.sdp!=='string'||d.sdp.length>12000))return fail()
  const peer={token:m.token,to:id(m.to)?m.to:null,relay:!!m.relay,pub:typeof m.pub==='string'&&m.pub.length===88?m.pub:null,description:d?{type:d.type,sdp:d.sdp}:null}
  const change=await q(m.op==='join'?
   `INSERT INTO after_hours_voice(room,seat,token,peer,seen) VALUES($1,$2,$3,$4,now())
    ON CONFLICT(room,seat) DO UPDATE SET token=$3,peer=$4,seen=now(),recipient=NULL,frames=NULL,seq=0,sent=NULL`:
   'UPDATE after_hours_voice SET peer=$4,seen=now() WHERE room=$1 AND seat=$2 AND token=$3',[...args,JSON.stringify(peer)])
  if(!change.rowCount)return fail('Call changed',200)
 }
 const result=await q("SELECT peer,seen<=now()-interval '60 seconds' AS stale FROM after_hours_voice WHERE room=$1 AND seat<>$2",[m.code,i])
 return reply({type:'call',peer:result.rows[0]?.stale?null:result.rows[0]?.peer||null,stale:!!result.rows[0]?.stale})
}
export default {async fetch(req){try{return await voice(req)}catch(e){if(e instanceof SyntaxError)return fail();return fail('Voice unavailable',503)}}}
