export function brandSlug(name:string){
 return (name||'').normalize('NFKC').trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/g,'')
}
export function brandPages(rows:any[]){
 const groups=new Map<string,any>()
 for(const p of rows){
  if(p.kind!=='products')continue
  const slug=brandSlug(p.facts.brand)
  if(!slug)continue
  const path=(p.lang==='en'?'':'/'+p.lang)+'/brands/'+slug+'/'
  if(!groups.has(path))groups.set(path,{path,lang:p.lang,slug,name:p.facts.brand.trim(),items:[],index:false})
  const group=groups.get(path)
  group.items.push(p)
  if(p.index&&!/^(demo|test)[-_]/i.test(p.code))group.index=true
 }
 return [...groups.values()]
}
