// Process-local rehearsal server. Runs the same credential, room, voice
// and chat handlers against disposable PostgreSQL. No environment secrets.
import {makeTestDb} from './pglite-prisma-adapter.mjs'
import {createPrismaRoomStore} from '../server/prisma-room-store.mjs'
import {createGameService} from '../server/game-action.mjs'
import {createVoiceHandler} from '../server/voice-handler.mjs'
import {makeActionHandler} from '../server/http-boundary.mjs'
import {validateGameAction} from '../server/game-request.mjs'
import {isRoomTextType,validateRoomTextAction} from '../server/room-comms.mjs'
export async function rehearsal(){
 const {db,prisma}=await makeTestDb()
 const service=createGameService(createPrismaRoomStore(prisma,{maxActiveRooms:12}))
 const voice=createVoiceHandler(()=>({async query(sql,args){
  const r=await db.query(sql,args)
  return {...r,rowCount:r.affectedRows??r.rows.length}
 }}))
 const action=makeActionHandler(()=>service,m=>isRoomTextType(m?.type)?validateRoomTextAction(m):validateGameAction(m))
 return {voice,action,db}
}
