export const catalogPageSize = 6
export function catalogTree(rows:any[]){
 const categories=rows.filter(p=>p.kind==='categories')
 const models=rows.filter(p=>p.kind==='products')
 const byCode=new Map(categories.map(p=>[p.code,p]))
 function ancestors(item:any){
   const chain:any[]=[]
   const seen=new Set([item])
   let node=byCode.get(item?.facts.category)
   while(node&&!seen.has(node)){
     chain.unshift(node)
     seen.add(node)
     node=byCode.get(node.facts.category)
   }
   return chain
 }
 function children(parent?:any){
   return categories.filter(c=>parent?c.facts.category===parent.code:!byCode.has(c.facts.category)).map(c=>({
     ...c,children:categories.filter(x=>x.facts.category===c.code),
     count:models.filter(m=>ancestors(m).includes(c)).length
   }))
 }
 return {categories,models,ancestors,children}
}
