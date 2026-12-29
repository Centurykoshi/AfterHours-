import pg from 'pg'
import {postgresUrl} from '../server/postgres-url.mjs'
import {makeActionHandler} from '../server/http-boundary.mjs'
import {careers,validate} from '../server/career.mjs'
let service
function getService(){
 const connectionString=postgresUrl(process.env.QUAY_CAREER_URL||process.env.DATABASE_URL)
 if(!connectionString)throw Error('No career database')
 return service??=careers(new pg.Pool({connectionString,max:2,connectionTimeoutMillis:4000,idleTimeoutMillis:10000}))
}
export default {fetch:makeActionHandler(getService,validate)}
