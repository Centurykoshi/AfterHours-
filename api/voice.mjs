import {postgresUrl} from '../server/postgres-url.mjs'
import pg from 'pg'
import {createVoiceHandler} from '../server/voice-handler.mjs'
let pool
export default {fetch:createVoiceHandler(()=>{
 if(!process.env.DATABASE_URL)return null
 pool??=new pg.Pool({connectionString:postgresUrl(process.env.DATABASE_URL),max:3,idleTimeoutMillis:10000,connectionTimeoutMillis:6000}).on('error',()=>{})
 return pool
})}
