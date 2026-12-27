export function usePageMeta(o:any){
 const {title,description,lang,path,links,page,image,noindex,faq,items,kind,crumb}=o
 const site=useRuntimeConfig().public.site.replace(/\/$/,'')
 const url=(v:string)=>site+encodeURI(v)
 const absolute=url(path), org=site+'/#organization'
 const graph:any[]=[
  {'@type':'Organization','@id':org,name:'Huanyu Global',alternateName:'山西寰宇国际贸易有限公司',url:site+'/',logo:site+'/images/logo.png'},
  {'@type':'WebSite','@id':site+'/#website',name:'Huanyu Global',url:site+'/',publisher:{'@id':org}},
  {'@type':kind,'@id':absolute+'#content',url:absolute,name:page?.title||title,description,inLanguage:lang,
    publisher:kind==='Product'?undefined:{'@id':org},image:image?site+image:undefined,
    ...(kind==='Article'?{headline:page?.title||title,datePublished:page?.published,author:page?.author?{'@type':'Person',name:page.author}:{'@id':org}}:{}),
    ...(kind==='Product'?{sku:page.code,model:page.code,brand:page.facts.brand?{'@type':'Brand',name:page.facts.brand}:undefined,
      additionalProperty:page.facts.specs.map((s:any)=>({'@type':'PropertyValue',name:s.name,value:s.value,unitText:s.unit||undefined}))}:{}),
    citation:page?.source||undefined}
 ]
 if(crumb.length>1)graph.push({'@type':'BreadcrumbList',itemListElement:crumb.map(([name,href]:string[],i:number)=>({'@type':'ListItem',position:i+1,name,item:url(href!)}))})
 if(items.length)graph.push({'@type':'ItemList',itemListElement:items.map((p:any,i:number)=>({'@type':'ListItem',position:i+1,name:p.title,url:url(p.path)}))})
 if(faq.length)graph.push({'@type':'FAQPage',mainEntity:faq.map(([q,a]:string[])=>({'@type':'Question',name:q,acceptedAnswer:{'@type':'Answer',text:a}}))})
 const variants=links.filter((l:any)=>l.index!==false)
 const en=variants.find((l:any)=>l.lang==='en')
 useHead({htmlAttrs:{lang},link:[{rel:'canonical',href:absolute},...noindex?[]:variants.map((l:any)=>({rel:'alternate',hreflang:l.lang,href:url(l.path)})),...en&&!noindex?[{rel:'alternate',hreflang:'x-default',href:url(en.path)}]:[]],
 script:[{type:'application/ld+json',innerHTML:JSON.stringify({'@context':'https://schema.org','@graph':graph}).replaceAll('<','\\u003c')}]})
 useSeoMeta({title,description,ogTitle:title,ogDescription:description,ogUrl:absolute,ogImage:image?site+image:undefined,ogSiteName:'Huanyu Global',ogType:kind==='Article'?'article':'website',twitterCard:'summary_large_image',robots:noindex?'noindex,follow':'index,follow'})
}
