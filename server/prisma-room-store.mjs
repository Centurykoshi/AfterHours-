// Prisma adapter; all credential material inside state is hashed before persistence.
// No DB access at import. The supplied Prisma client is dedicated to this game.
const date=n=>new Date(n);
const isConflict=e=>e?.code==='P2034';
export function createPrismaRoomStore(prisma,{maxActiveRooms=256}={}){
 if(!prisma?.afterHoursRoom||typeof prisma.$transaction!=='function')throw new TypeError('Dedicated game Prisma client required');
 if(!Number.isInteger(maxActiveRooms)||maxActiveRooms<1||maxActiveRooms>4096)throw new TypeError('Invalid room capacity');
 return {
  async create({code,state,version,expiresAt,now}){
   try{return await prisma.$transaction(async tx=>{
    await tx.afterHoursRoom.deleteMany({where:{expiresAt:{lte:date(now)}}});
    const count=await tx.afterHoursRoom.count({where:{expiresAt:{gt:date(now)}}});
    if(count>=maxActiveRooms)return 'capacity';
    await tx.afterHoursRoom.create({data:{code,state,version,expiresAt:date(expiresAt)}});
    return 'created';
   },{isolationLevel:'Serializable',maxWait:2000,timeout:5000});}
   catch(e){if(e?.code==='P2002')return 'collision';if(isConflict(e))return 'retry';throw e;}
  },
  async claimCreate({codes,digest,state,version,expiresAt,now}){
   if(!Array.isArray(codes)||codes.length<1||codes.length>8||new Set(codes).size!==codes.length||typeof digest!=='string'||!/^[a-f0-9]{64}$/.test(digest))throw new TypeError('Bounded host claim required');
   const bytes=Buffer.from(digest,'hex'),lockA=bytes.readInt32BE(0),lockB=bytes.readInt32BE(4);
   try{return await prisma.$transaction(async tx=>{
    // Per-claim xact lock + serializable candidate scan/insert. This covers
    // simultaneous retries even when a once-colliding earlier salt expires.
    const locked=await tx.$queryRaw`SELECT pg_try_advisory_xact_lock(${lockA}::int,${lockB}::int) AS locked`;
    if(locked[0]?.locked!==true)return {status:'retry'};
    const present=await tx.afterHoursRoom.findMany({where:{code:{in:codes},expiresAt:{gt:date(now)}},select:{code:true,state:true,version:true,expiresAt:true}});
    const existing=present.find(row=>Array.isArray(row.state?.keys)&&row.state.keys[0]===digest);
    if(existing)return {status:'existing',code:existing.code,state:existing.state,version:existing.version};
    const code=codes.find(x=>!present.some(row=>row.code===x));
    if(!code)return {status:'collision'};
    await tx.afterHoursRoom.deleteMany({where:{expiresAt:{lte:date(now)}}});
    if(await tx.afterHoursRoom.count({where:{expiresAt:{gt:date(now)}}})>=maxActiveRooms)return {status:'capacity'};
    const stored={...state,code};await tx.afterHoursRoom.create({data:{code,state:stored,version,expiresAt:date(expiresAt)}});
    return {status:'created',code,state:stored,version};
   },{isolationLevel:'Serializable',maxWait:2000,timeout:5000});}
   catch(e){if(e?.code==='P2002'||isConflict(e))return {status:'retry'};throw e;}
  },
  async load(code,now){
   const row=await prisma.afterHoursRoom.findUnique({where:{code},select:{state:true,version:true,expiresAt:true}});
   if(!row||new Date(row.expiresAt).getTime()<=now)return null;
   return {state:row.state,version:row.version};
  },
  async compareAndSwap({code,state,version,expiresAt,now}){
   const r=await prisma.afterHoursRoom.updateMany({where:{code,version,expiresAt:{gt:date(now)}},data:{state,version:{increment:1},expiresAt:date(expiresAt)}});
   return r.count===1;
  }
 };
}
