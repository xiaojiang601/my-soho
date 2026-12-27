// Fixed public routes only. Do not relay browser credentials to the management service.
export default defineEventHandler(async event=>{
  const route=getRouterParam(event,'route')||''
  const isFile=/^files\/[a-fA-F0-9-]{36}$/.test(route)
  const read=(event.method==='GET'||(isFile&&event.method==='HEAD')) && (route==='pages'||route==='resolve'||isFile)
  const write=event.method==='POST' && ['files','inquiries','searches'].includes(route)
  if(!read&&!write) throw createError({statusCode:404})
  if(write && Number(getHeader(event,'content-length'))>6*1024*1024)throw createError({statusCode:413})
  const target=useRuntimeConfig(event).internalApi+'/public/'+route
  const query=route==='resolve'? '?path='+encodeURIComponent(String(getQuery(event).path||'')):''
  const headers:Record<string,string>={}
  if(route==='searches'){
    headers['user-agent']=getHeader(event,'user-agent')||''
    if(Number(getHeader(event,'content-length'))>4096)throw createError({statusCode:413})
  }
  if(write)headers['content-type']=getHeader(event,'content-type')||'application/json'
  if(isFile&&read){const range=getHeader(event,'range');if(range)headers.range=range}
  const res=await fetch(target+query,{method:event.method,redirect:'error',headers,signal:AbortSignal.timeout(isFile?120000:16000),
    body:write?new Uint8Array(await readRawBody(event,false)||[]):undefined})
  setResponseStatus(event,res.status)
  for(const k of ['content-type','content-disposition','cache-control','x-content-type-options','accept-ranges','content-range','content-length']){
    const v=res.headers.get(k);if(v)setHeader(event,k,v)
  }
  if(event.method==='HEAD')return ''
  return Buffer.from(await res.arrayBuffer())
})
