// Test-only Prisma-shaped adapter executing actual parameterized PostgreSQL SQL
// on PGlite. It is NOT the production Prisma driver. Exercises production room
// store's exact ORM arguments, SQL constraints, CAS, transactions and expiry.
import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const schema=readFileSync(new URL('../prisma/game-rooms.sql',import.meta.url),'utf8');
export async function makeTestDb({initialize=true}={}){
 const db=new PGlite();if(initialize)await db.exec(schema);
 let calls=0;
 function model(conn){return {
  async deleteMany({where}){calls++;assert(where.expiresAt.lte instanceof Date);const r=await conn.query('DELETE FROM public.after_hours_rooms WHERE expires_at <= $1',[where.expiresAt.lte]);return {count:r.affectedRows};},
  async count({where}){calls++;assert(where.expiresAt.gt instanceof Date);return Number((await conn.query('SELECT count(*) AS n FROM public.after_hours_rooms WHERE expires_at > $1',[where.expiresAt.gt])).rows[0].n);},
  async create({data}){calls++;try{const r=await conn.query('INSERT INTO public.after_hours_rooms(code,state,version,expires_at) VALUES($1,$2::jsonb,$3,$4) RETURNING code,state,version,expires_at AS "expiresAt"',[data.code,JSON.stringify(data.state),data.version,data.expiresAt]);return r.rows[0];}catch(e){if(e.code==='23505')throw Object.assign(new Error('test unique conflict'),{code:'P2002'});throw e;}},
  async findMany({where,select}){calls++;assert.deepEqual(select,{code:true,state:true,version:true,expiresAt:true});const ids=where.code.in;assert(ids.length>=1&&ids.length<=8);const params=ids.map((_,i)=>'$'+(i+1)).join(',');return (await conn.query('SELECT code,state,version,expires_at AS "expiresAt" FROM public.after_hours_rooms WHERE code IN ('+params+') AND expires_at>$'+(ids.length+1),[...ids,where.expiresAt.gt])).rows;},
  async findUnique({where,select}){calls++;assert.deepEqual(select,{state:true,version:true,expiresAt:true});const r=await conn.query('SELECT state,version,expires_at AS "expiresAt" FROM public.after_hours_rooms WHERE code=$1',[where.code]);return r.rows[0]??null;},
  async updateMany({where,data}){calls++;assert.equal(data.version.increment,1);assert(where.expiresAt.gt instanceof Date);const r=await conn.query('UPDATE public.after_hours_rooms SET state=$1::jsonb,version=version+1,expires_at=$2 WHERE code=$3 AND version=$4 AND expires_at>$5',[JSON.stringify(data.state),data.expiresAt,where.code,where.version,where.expiresAt.gt]);return {count:r.affectedRows};}
 }};
 const prisma={afterHoursRoom:model(db),async $transaction(fn,opts){assert.equal(opts.isolationLevel,'Serializable');assert.equal(opts.maxWait,2000);assert.equal(opts.timeout,5000);return db.transaction(tx=>fn({afterHoursRoom:model(tx),async $queryRaw(strings,...values){calls++;assert.equal(strings.join('?'),'SELECT pg_try_advisory_xact_lock(?::int,?::int) AS locked');return (await tx.query('SELECT pg_try_advisory_xact_lock($1::int,$2::int) AS locked',values)).rows;}}));}}
 return {db,prisma,get calls(){return calls},schema};
}
