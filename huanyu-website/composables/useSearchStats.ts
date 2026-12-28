const storageKey='huanyu.search'
type Hit={id:string,time:number,term:string,scope:string}
function hits():Hit[]{
 try{return JSON.parse(sessionStorage.getItem(storageKey)||'[]').filter((h:Hit)=>Date.now()-h.time<1800000)}
 catch{return []}
}
export function lastSearchId(){
 return hits()[0]?.id
}
export function useSearchStats(query:Ref<string>,results:ComputedRef<any[]>,prefix:string){
 const route=useRoute()
 let timer:ReturnType<typeof setTimeout>
 function record(){
  clearTimeout(timer)
  captureSearch(query.value,results.value.length,prefix,route.path)
 }
 function schedule(){
  clearTimeout(timer)
  if(query.value.trim())timer=setTimeout(record,950)
 }
 onMounted(schedule)
 watch(query,schedule)
 onBeforeUnmount(()=>clearTimeout(timer))
 return record
}

export function captureSearch(value:string,count:number,prefix:string,scope:string){
  const term=value.trim().normalize('NFKC').toLowerCase().replace(/\s+/g,' ')
  if(!term||term.length>100||/@|https?:|\d{9,}/.test(term))return
  try{
   const previous=hits()
   const now=Date.now()
   const old=previous.find(h=>h.scope===scope&&h.term===term&&now-h.time<300000)
   const hit=old||{id:crypto.randomUUID(),time:now,scope,term}
   sessionStorage.setItem(storageKey,JSON.stringify([hit,...previous.filter(h=>h.id!==hit.id)].slice(0,50)))
   if(!old)void $fetch('/gateway/public/searches',{method:'POST',keepalive:true,retry:0,body:{
    id:hit.id,term,scope,lang:prefix.slice(1)||'en',matches:count
   }}).catch(()=>{})
  }catch{}
}
