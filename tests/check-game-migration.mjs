import assert from 'node:assert/strict';import {PGlite} from '@electric-sql/pglite';import {readFileSync} from 'node:fs';
import {applyGameSchema,migrationAuthorized,PROJECT,SQL_SHA} from '../scripts/migrate-game-schema.mjs';
const sql=readFileSync(new URL('../prisma/game-rooms.sql',import.meta.url),'utf8');let n=0;
const eq=(a,b)=>{assert.deepEqual(a,b);n++};const reject=async(p,code)=>{await assert.rejects(p,e=>e.migrationCode===code);n++};
const env={VERCEL:'1',CI:'true',VERCEL_ENV:'production',VERCEL_TARGET_ENV:'production',VERCEL_PROJECT_ID:PROJECT,AFTER_HOURS_ALLOW_GAME_SCHEMA:'1',DATABASE_URL:'synthetic-not-a-connection'};const args=['--apply-after-hours-schema-v1'];eq(migrationAuthorized(env,args),true);
for(const k of Object.keys(env)){if(k==='VERCEL_TARGET_ENV')continue;eq(migrationAuthorized({...env,[k]:k==='DATABASE_URL'?'':'wrong'},args),false);}
eq(migrationAuthorized({...env,VERCEL_TARGET_ENV:'preview'},args),false);eq(migrationAuthorized(env,[]),false);eq(migrationAuthorized(env,[...args,'extra']),false);
const db=new PGlite();try{
 await reject(applyGameSchema(db,sql+' '),'SQL_CHECKSUM');eq((await db.query("SELECT to_regclass('public.after_hours_rooms') AS t")).rows[0].t,null);
 eq(await applyGameSchema(db,sql),'created');
 const seed={code:'ABCDEF',keys:['a'.repeat(64)]};await db.query("INSERT INTO public.after_hours_rooms(code,state,version,expires_at) VALUES($1,$2::jsonb,3,$3)",['ABCDEF',JSON.stringify(seed),new Date('2030-01-01')]);
 const before=(await db.query('SELECT * FROM public.after_hours_rooms')).rows;eq(await applyGameSchema(db,sql),'already-ready');eq((await db.query('SELECT * FROM public.after_hours_rooms')).rows,before);
 await db.exec('CREATE INDEX extra_wrong_idx ON public.after_hours_rooms(version)');await reject(applyGameSchema(db,sql),'INDEX_SHAPE');eq((await db.query('SELECT * FROM public.after_hours_rooms')).rows,before);await db.exec('DROP INDEX public.extra_wrong_idx');
 await db.exec('ALTER TABLE public.after_hours_rooms ADD COLUMN extra integer');await reject(applyGameSchema(db,sql),'COLUMN_SHAPE');await db.exec('ALTER TABLE public.after_hours_rooms DROP COLUMN extra');
 await db.exec('ALTER TABLE public.after_hours_rooms DROP CONSTRAINT after_hours_rooms_version_check');await db.exec('ALTER TABLE public.after_hours_rooms ADD CONSTRAINT after_hours_rooms_version_check CHECK(version >= -1)');await reject(applyGameSchema(db,sql),'CONSTRAINT_SHAPE');await db.exec('ALTER TABLE public.after_hours_rooms DROP CONSTRAINT after_hours_rooms_version_check');await db.exec('ALTER TABLE public.after_hours_rooms ADD CONSTRAINT after_hours_rooms_version_check CHECK(version >= 0)');
 await db.exec('ALTER TABLE public.after_hours_rooms ENABLE ROW LEVEL SECURITY');await reject(applyGameSchema(db,sql),'TABLE_SHAPE');await db.exec('ALTER TABLE public.after_hours_rooms DISABLE ROW LEVEL SECURITY');
 await db.exec('CREATE TABLE public.unrelated(id int)');await db.exec('INSERT INTO public.unrelated VALUES(22)');await reject(applyGameSchema(db,sql),'UNEXPECTED_OBJECTS');eq((await db.query('SELECT * FROM public.unrelated')).rows,[{id:22}]);eq((await db.query('SELECT * FROM public.after_hours_rooms')).rows,before);await db.exec('DROP TABLE public.unrelated');
 await db.exec('CREATE TYPE public.other_app_type AS ENUM (\'before\',\'after\')');await reject(applyGameSchema(db,sql),'UNEXPECTED_OBJECTS');await db.exec('DROP TYPE public.other_app_type');eq(await applyGameSchema(db,sql),'already-ready');
}finally{await db.close()}
const bad=new PGlite();try{
 await bad.exec('CREATE TABLE public.old_app(id int); INSERT INTO public.old_app VALUES(7)');await reject(applyGameSchema(bad,sql),'UNEXPECTED_OBJECTS');eq((await bad.query('SELECT * FROM public.old_app')).rows,[{id:7}]);eq((await bad.query("SELECT to_regclass('public.after_hours_rooms') AS t")).rows[0].t,null);await bad.exec('DROP TABLE public.old_app');
 const lockBusy={query:q=>q.includes('pg_try_advisory_xact_lock')?Promise.resolve({rows:[{locked:false}]}):bad.query(q),exec:q=>bad.exec(q)};await reject(applyGameSchema(lockBusy,sql),'LOCK_BUSY');eq((await bad.query("SELECT to_regclass('public.after_hours_rooms') AS t")).rows[0].t,null);
 // Force failure after successful DDL and assert whole transaction rolls back.
 const forced={query:q=>q.includes('FROM pg_attribute a')?Promise.resolve({rows:[]}):bad.query(q),exec:q=>bad.exec(q)};await reject(applyGameSchema(forced,sql),'COLUMN_SHAPE');eq((await bad.query("SELECT to_regclass('public.after_hours_rooms') AS t")).rows[0].t,null);eq(await applyGameSchema(bad,sql),'created');
}finally{await bad.close()}
console.log('Guarded additive catalog migration gates PASS',n,'exact SQL SHA',SQL_SHA,'; no real database');
