// Server-only same-origin JSON boundary. Never log request bodies, room keys,
// connection details or database exceptions. Uses exact validated game actions.
const headers={'content-type':'application/json; charset=utf-8','cache-control':'no-store, private','x-content-type-options':'nosniff','referrer-policy':'no-referrer'};
const response=(status,payload)=>new Response(JSON.stringify(payload),{status,headers});
const error=(status,message)=>response(status,{type:'error',message});
const maxBytes=12288;
async function readRequest(req){
 const length=req.headers.get('content-length');if(length!==null&&(!/^\d+$/.test(length)||Number(length)>maxBytes))throw new RangeError();
 const reader=req.body?.getReader();if(!reader)throw new SyntaxError();
 let bytes=0;const chunks=[];
 try{for(;;){const {value,done}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>maxBytes){await reader.cancel();throw new RangeError()}chunks.push(value)}}finally{reader.releaseLock()}
 const joined=new Uint8Array(bytes);let at=0;for(const c of chunks){joined.set(c,at);at+=c.byteLength}
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(joined));
}
export function makeActionHandler(getService,validateAction){
 return async function handle(request){
  if(request.method!=='POST')return new Response(JSON.stringify({type:'error',message:'POST required.'}),{status:405,headers:{...headers,allow:'POST'}});
  const origin=request.headers.get('origin');
  if(origin!==null&&origin!==new URL(request.url).origin)return error(403,'Origin not permitted.');
  if(request.headers.get('sec-fetch-site')==='cross-site')return error(403,'Origin not permitted.');
  if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return error(415,'JSON required.');
  let data;
  try{data=await readRequest(request)}catch(e){return error(e instanceof RangeError?413:400,'Invalid request body.');}
  const validation=validateAction(data);if(!validation.ok)return error(400,validation.error);
  try{const service=await getService();const result=await service.processAction(validation.value);return response(200,result)}catch{return error(503,'Online game rooms are temporarily unavailable. Your local saves are unchanged.');}
 }
}
