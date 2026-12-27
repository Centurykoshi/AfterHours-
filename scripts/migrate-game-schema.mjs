// One-time, game-only migration. Never invoked by regular build or API.
// No application row reads; only catalog checks and exact additive DDL.
import {readFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import {pathToFileURL} from 'node:url';
export const SQL_SHA='f63a4eb2234c7a083b48fd00d9986491fab0fcb12794bc129354785e9d3e8b84';
export const PROJECT='prj_u04GVIFmK2OXfH6lrZnffMocsYvd';
export const schemaFile=new URL('../prisma/game-rooms.sql',import.meta.url);
const sha=s=>createHash('sha256').update(s).digest('hex');
const failure=code=>Object.assign(new Error(code),{migrationCode:code});
export function migrationAuthorized(env,args){return args.length===1&&args[0]==='--apply-after-hours-schema-v1'&&env.VERCEL==='1'&&(env.CI==='true'||env.CI==='1')&&env.VERCEL_ENV==='production'&&(!env.VERCEL_TARGET_ENV||env.VERCEL_TARGET_ENV==='production')&&env.VERCEL_PROJECT_ID===PROJECT&&env.AFTER_HOURS_ALLOW_GAME_SCHEMA==='1'&&typeof env.DATABASE_URL==='string'&&env.DATABASE_URL.length>0;}
const columns=[
 {name:'code',type:'character varying(6)',required:true,collation:'C',default_expr:null,identity:'',generated:''},
 {name:'state',type:'jsonb',required:true,collation:null,default_expr:null,identity:'',generated:''},
 {name:'version',type:'integer',required:true,collation:null,default_expr:'0',identity:'',generated:''},
 {name:'expires_at',type:'timestamp(3) with time zone',required:true,collation:null,default_expr:null,identity:'',generated:''}
];
const compact=s=>s.replace(/\s+/g,' ').trim();
const constraints=[
 {name:'after_hours_rooms_code_check',type:'c',validated:true,definition:"CHECK (code::text ~ '^[A-HJ-NP-Z2-9]{6}$'::text)"},
 {name:'after_hours_rooms_pkey',type:'p',validated:true,definition:'PRIMARY KEY (code)'},
 {name:'after_hours_rooms_state_check',type:'c',validated:true,definition:compact("CHECK (COALESCE(jsonb_typeof(state) = 'object'::text AND jsonb_typeof(state -> 'code'::text) = 'string'::text AND (state ->> 'code'::text) = code::text AND CASE WHEN jsonb_typeof(state -> 'keys'::text) = 'array'::text THEN jsonb_array_length(state -> 'keys'::text) >= 1 AND jsonb_array_length(state -> 'keys'::text) <= 2 AND jsonb_typeof((state -> 'keys'::text) -> 0) = 'string'::text AND (state #>> '{keys,0}'::text[]) ~ '^[a-f0-9]{64}$'::text AND (jsonb_array_length(state -> 'keys'::text) = 1 OR jsonb_typeof((state -> 'keys'::text) -> 1) = 'string'::text AND (state #>> '{keys,1}'::text[]) ~ '^[a-f0-9]{64}$'::text AND (state #>> '{keys,0}'::text[]) <> (state #>> '{keys,1}'::text[])) ELSE false END, false))")},
 {name:'after_hours_rooms_version_check',type:'c',validated:true,definition:'CHECK (version >= 0)'}
];
const indexes=[
 {name:'after_hours_rooms_expires_at_idx',valid:true,ready:true,unique:false,primary:false,definition:'CREATE INDEX after_hours_rooms_expires_at_idx ON public.after_hours_rooms USING btree (expires_at)'},
 {name:'after_hours_rooms_pkey',valid:true,ready:true,unique:true,primary:true,definition:'CREATE UNIQUE INDEX after_hours_rooms_pkey ON public.after_hours_rooms USING btree (code)'}
];
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const USER_RELATIONS=`SELECT n.nspname AS schema,c.relname AS name,c.relkind AS kind FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE left(n.nspname,3)<>'pg_' AND n.nspname<>'information_schema' AND c.relkind IN ('r','p','v','m','f','S','c') AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid='pg_class'::regclass AND d.objid=c.oid AND d.deptype='e') ORDER BY n.nspname,c.relname`;
const USER_FUNCTIONS=`SELECT n.nspname AS schema,p.proname AS name FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE left(n.nspname,3)<>'pg_' AND n.nspname<>'information_schema' AND NOT EXISTS(SELECT 1 FROM pg_depend d WHERE d.classid='pg_proc'::regclass AND d.objid=p.oid AND d.deptype='e')`;
const USER_TYPES=`SELECT n.nspname AS schema,t.typname AS name FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace WHERE left(n.nspname,3)<>'pg_' AND n.nspname<>'information_schema' AND t.typtype IN ('e','d','r','m') AND NOT EXISTS(SELECT 1 FROM pg_depend d WHERE d.classid='pg_type'::regclass AND d.objid=t.oid AND d.deptype='e')`;
const TABLE_META=`SELECT c.relpersistence AS persistence,c.relkind AS kind,c.relrowsecurity AS rls,c.relforcerowsecurity AS force_rls,c.relispartition AS partition FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname='after_hours_rooms'`;
const COLUMN_META=`SELECT a.attname AS name,format_type(a.atttypid,a.atttypmod) AS type,a.attnotnull AS required,co.collname AS collation,pg_get_expr(ad.adbin,ad.adrelid,true) AS default_expr,a.attidentity AS identity,a.attgenerated AS generated FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace LEFT JOIN pg_attrdef ad ON ad.adrelid=c.oid AND ad.adnum=a.attnum LEFT JOIN pg_collation co ON co.oid=a.attcollation WHERE n.nspname='public' AND c.relname='after_hours_rooms' AND a.attnum>0 AND NOT a.attisdropped ORDER BY a.attnum`;
// PG18 may store ordinary NOT NULL constraints as contype n; nullability is
// already strictly checked per-column. All other constraints are compared exactly.
const CONSTRAINT_META=`SELECT conname AS name,contype AS type,convalidated AS validated,pg_get_constraintdef(oid,true) AS definition FROM pg_constraint WHERE conrelid='public.after_hours_rooms'::regclass AND contype<>'n' ORDER BY conname`;
const INDEX_META=`SELECT c.relname AS name,i.indisvalid AS valid,i.indisready AS ready,i.indisunique AS unique,i.indisprimary AS primary,pg_get_indexdef(i.indexrelid) AS definition FROM pg_index i JOIN pg_class c ON c.oid=i.indexrelid WHERE i.indrelid='public.after_hours_rooms'::regclass ORDER BY c.relname`;
const OTHER_META=`SELECT (SELECT count(*) FROM pg_trigger WHERE tgrelid='public.after_hours_rooms'::regclass AND NOT tgisinternal)::int AS triggers,(SELECT count(*) FROM pg_policy WHERE polrelid='public.after_hours_rooms'::regclass)::int AS policies,(SELECT count(*) FROM pg_rewrite WHERE ev_class='public.after_hours_rooms'::regclass)::int AS rules,(SELECT count(*) FROM pg_inherits WHERE inhrelid='public.after_hours_rooms'::regclass OR inhparent='public.after_hours_rooms'::regclass)::int AS inheritance`;
const SCHEMA_PRIV=`SELECT has_schema_privilege(current_user,'public','USAGE') AS usage,has_schema_privilege(current_user,'public','CREATE') AS create`;
const TABLE_PRIV=`SELECT has_table_privilege(current_user,'public.after_hours_rooms','SELECT') AS select,has_table_privilege(current_user,'public.after_hours_rooms','INSERT') AS insert,has_table_privilege(current_user,'public.after_hours_rooms','UPDATE') AS update,has_table_privilege(current_user,'public.after_hours_rooms','DELETE') AS delete`;
async function verify(db){
 const rows=async s=>(await db.query(s)).rows;
 if(!eq(await rows(USER_RELATIONS),[{schema:'public',name:'after_hours_rooms',kind:'r'}])||(await rows(USER_FUNCTIONS)).length!==0||(await rows(USER_TYPES)).length!==0)throw failure('UNEXPECTED_OBJECTS');
 if(!eq(await rows(TABLE_META),[{persistence:'p',kind:'r',rls:false,force_rls:false,partition:false}]))throw failure('TABLE_SHAPE');
 if(!eq(await rows(COLUMN_META),columns))throw failure('COLUMN_SHAPE');
 if(!eq((await rows(CONSTRAINT_META)).map(c=>({...c,definition:compact(c.definition)})),constraints))throw failure('CONSTRAINT_SHAPE');
 if(!eq((await rows(INDEX_META)).map(c=>({...c,definition:compact(c.definition)})),indexes))throw failure('INDEX_SHAPE');
 if(!eq(await rows(OTHER_META),[{triggers:0,policies:0,rules:0,inheritance:0}]))throw failure('TABLE_BEHAVIOR');
 const schemaPriv=(await rows(SCHEMA_PRIV))[0],tablePriv=(await rows(TABLE_PRIV))[0];
 if(schemaPriv?.usage!==true||!['select','insert','update','delete'].every(k=>tablePriv?.[k]===true))throw failure('MISSING_PRIVILEGES');
}
export async function applyGameSchema(db,sql){
 if(sha(sql)!==SQL_SHA)throw failure('SQL_CHECKSUM');
 await db.exec('BEGIN');
 try{
  await db.exec("SET LOCAL lock_timeout='2s'; SET LOCAL statement_timeout='8s'; SET LOCAL idle_in_transaction_session_timeout='10s'");
  const lock=(await db.query('SELECT pg_try_advisory_xact_lock(220743918,971012) AS locked')).rows[0];if(lock?.locked!==true)throw failure('LOCK_BUSY');
  const pre=(await db.query(USER_RELATIONS)).rows;
  if((await db.query(USER_FUNCTIONS)).rows.length!==0||(await db.query(USER_TYPES)).rows.length!==0)throw failure('UNEXPECTED_OBJECTS');
  if(pre.length){await verify(db);await db.exec('COMMIT');return 'already-ready';}
  const priv=(await db.query(SCHEMA_PRIV)).rows[0];if(!priv?.usage||!priv?.create)throw failure('MISSING_PRIVILEGES');
  await db.exec(sql);await verify(db);await db.exec('COMMIT');return 'created';
 }catch(e){try{await db.exec('ROLLBACK');}catch{}throw failure(e?.migrationCode??'DATABASE_SCHEMA_CHECK_FAILED');}
}
async function main(){
 if(!migrationAuthorized(process.env,process.argv.slice(2))){console.error('AFTER_HOURS_SCHEMA denied');process.exitCode=1;return;}
 let pool,client;
 try{
  const sql=await readFile(schemaFile,'utf8');if(sha(sql)!==SQL_SHA)throw failure('SQL_CHECKSUM');
  const {Pool}=await import('pg');pool=new Pool({connectionString:process.env.DATABASE_URL,max:1,connectionTimeoutMillis:5000});client=await pool.connect();
  const result=await applyGameSchema({query:s=>client.query(s),exec:s=>client.query(s)},sql);console.log('AFTER_HOURS_SCHEMA '+result);
 }catch(e){console.error('AFTER_HOURS_SCHEMA failed '+(e?.migrationCode??'CONNECTION_OR_CONFIGURATION'));process.exitCode=1;}
 finally{client?.release();if(pool)try{await pool.end();}catch{process.exitCode=1;}}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await main();
