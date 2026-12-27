import {postgresUrl} from './postgres-url.mjs'
// Server only. No secret read or client initialization at module import/build.
import {createGameService} from './game-action.mjs';
import {createPrismaRoomStore} from './prisma-room-store.mjs';
let servicePromise;
export function getGameService(){
 if(!servicePromise)servicePromise=(async()=>{
  const connectionString=postgresUrl(process.env.DATABASE_URL);
  if(typeof connectionString!=='string'||!connectionString)throw new Error('Game database unavailable');
  const [{PrismaClient},{PrismaPg}]=await Promise.all([import('./generated/game-db/index.js'),import('@prisma/adapter-pg')]);
  const client=new PrismaClient({adapter:new PrismaPg({connectionString,max:3,connectionTimeoutMillis:3000,idleTimeoutMillis:10000})});
  return createGameService(createPrismaRoomStore(client));
 })().catch(()=>{servicePromise=undefined;throw new Error('Game database unavailable');});
 return servicePromise;
}
