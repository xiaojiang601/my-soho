<script setup lang="ts">
import {words} from '~/utils/words'
import {sections,guides,mainPaths,family} from '~/utils/library'
const cfg=useRuntimeConfig(),route=useRoute()
const api=import.meta.server?cfg.internalApi:'/gateway'
const path=decodeURI(route.path).replace(/\/*$/,'/')
const {data,error}=await useFetch<any[]>(api+'/public/pages',{key:'pages-'+path,timeout:10000,retry:1})
if(error.value)throw createError({statusCode:503,statusMessage:'Catalogue temporarily unavailable'})
const all=data.value||[]
const page=all.find(p=>p.path===path)
const first=path.split('/')[1]!
const locales=[...new Set<string>(['en','zh-cn',...all.map(p=>p.lang)])]
const lang=page?.lang||(locales.includes(first)&&first!=='en'?first:'en')
const zh=lang.startsWith('zh'),t:string[]=words[lang]||words.en!
const pre=(l:string)=>l==='en'?'':'/'+l
const prefix=pre(lang),local=path.slice(prefix.length)
const rows=all.filter(p=>p.lang===lang)
const home=local==='/',quote=local==='/request-a-quote/',products=local==='/products/',resources=local==='/resources/',apps=local==='/applications/'
const range=sections.find(s=>local==='/range/'+s[0]+'/')
const guide=guides.find(g=>local==='/'+g[0]+'/')
const brands=brandPages(all)
const brand=brands.find(b=>b.path===path)
const primary=lang==='en'||lang==='zh-cn'
if(!brand&&!page&&!quote&&!(primary?mainPaths.includes(local):home||products||resources)){
 const r:any=await $fetch(api+'/public/resolve',{query:{path}}).catch(e=>{throw createError({statusCode:e.statusCode===404?404:503})})
 if(!r?.path||r.path===path||!/^\/[^/]/.test(r.path))throw createError({statusCode:404})
 await navigateTo(r.path,{redirectCode:301})
}
const links=brand?brands.filter(b=>b.slug===brand.slug):page?all.filter(p=>p.entryId===page.entryId):locales.filter(l=>['en','zh-cn'].includes(l)||home||products||resources||quote).map(l=>({lang:l,path:pre(l)+local,index:['en','zh-cn'].includes(l)}))
const {categories,models,children,ancestors}=catalogTree(rows)
const familyImages:Record<string,string>={}
for(const s of sections){
 const hit=models.find((p:any)=>p.facts.assets?.[0]&&family(p)===s[0])
 if(hit)familyImages[s[0]]='/gateway/public/files/'+hit.facts.assets[0]
}
const category=page?.kind==='categories'
const roots=children()
const nodes=category?children(page):range?roots.filter(c=>family(c)===range[0]):roots
const direct:any[]=brand?brand.items:category?models.filter(m=>ancestors(m).includes(page)):models
const number=Number(route.query.page||1)
const paged=(products||category||brand)&&number>1
if((products||category||brand)&&(!Number.isSafeInteger(number)||number<1||number>Math.max(1,Math.ceil(direct.length/catalogPageSize))))throw createError({statusCode:404})
const suffix=paged?'?page='+number:''
const selectedCode=String(route.query.category||'')
const selectedNode=categories.find(c=>c.code.toLowerCase()===selectedCode.toLowerCase())
if(products&&selectedNode)await navigateTo(selectedNode.path,{redirectCode:302})


const items=category?direct:rows.filter(p=>resources?['articles','pages'].includes(p.kind):apps?p.kind==='solutions':p.kind==='products'&&(!range||family(p)===range[0]))
const list=products||resources||apps||range||page?.kind==='categories'||(home&&!primary)
const brandTypes=categories.filter(c=>brand?.items.some((m:any)=>m.facts.category===c.code))
const types=brandTypes.map(c=>c.title).join(zh?'、':', ')
const title=brand?brand.name+(zh?' 液压产品':' Hydraulic Products'):page?.title||guide?.[zh?2:1]||range?.[zh?3:2]||(quote?t[2]:apps?(zh?'行业应用':'Applications'):resources?t[1]:home&&primary?(zh?'液压泵、阀与动力单元':'Hydraulic pumps, valves & power units'):t[0])
const summary=brand?(zh?'浏览'+brand.name+'的'+(types||'液压产品')+'，核对型号和技术参数，按型号询价。':'Explore '+brand.name+' '+(types||'hydraulic components')+'. Compare model specifications and request a quote by part number.'):page?.summary||guide?.[zh?4:3]||range?.[zh?5:4]||(quote?(zh?'发送型号、数量及图纸，获取报价。':'Send a part number, quantity and drawing for a quotation.'):resources?(zh?'液压元件识别与替换指南。':'Identification and replacement guides for hydraulic equipment.'):apps?(zh?'根据设备工况选择液压元件。':'Select hydraulic components for mining, mobile and industrial machinery.'):(zh?'查找液压泵、控制阀、动力单元及备件，按型号、图纸和接口要求询价。':'Find hydraulic pumps, control valves, power units and spares. Compare specifications and request a quote by model or drawing.'))
const faq=home&&primary?(zh?[
 ['铭牌不完整，可以询价吗？','可以。请提供设备型号、零件全景、安装面和油口照片，注明可辨认的编号。'],
 ['排量相同的泵可以直接替换吗？','不能只凭排量判断。还需核对压力、转速、旋向、轴端、安装法兰和油口。'],
 ['如何同时询价多个型号？','在产品列表勾选对比，点击获取报价。也可以在询价表中逐行添加型号和数量。']
]:[
 ['Can I request a quote without a complete part number?','Yes. Include the machine model, any readable markings and photos of the mounting face and ports.'],
 ['Does equal displacement make two pumps interchangeable?','No. Also compare pressure, speed, rotation, shaft, mounting flange and ports against the original drawing.'],
 ['How can I quote several models together?','Select Compare on the product list and request a quote, or add each model and quantity directly on the inquiry form.']
]):[]
const crumb=[[zh?'首页':'Home',prefix+'/']]
if(brand||page||range||guide&&local.startsWith('/resources/'))crumb.push(page&&['articles','pages'].includes(page.kind)||local.startsWith('/resources/')?[t[1]!,prefix+'/resources/']:[t[0]!,prefix+'/products/'])
if(category||page?.kind==='products')for(const parent of ancestors(page))crumb.push([parent.title,parent.path])
if(!home)crumb.push([title,path])
const kind=page?.kind==='products'?'Product':page?.kind==='articles'||guide&&local.startsWith('/resources/')?'Article':list||brand?'CollectionPage':local==='/about-us/'?'AboutPage':'WebPage'
usePageMeta({title:(page?.seoTitle||title)+(paged?(zh?" · 第"+number+"页":" · Page "+number):""),description:page?.seoDescription||summary,lang,path:path+suffix,links:paged?[]:links,page,kind,crumb,faq,
 image:home?'/images/1.jpg':range?'/images/'+range[1]+'.jpg':undefined,
 noindex:!!brand&&!brand.index||quote||page?.index===false||(!primary&&!page)||!!route.query.q||!!route.query.category,
 items:products||category||brand?[...(paged||brand?[]:nodes),...direct.slice((number-1)*catalogPageSize,number*catalogPageSize)].filter(p=>p.index):list&&!page?items.filter(p=>p.index):[]})
</script>
<template>
<SiteHeader :roots="roots" :prefix="prefix" :t="t" :links="links" :lang="lang" :zh="zh" :model="page?.kind==='products'?page.code:''"/>
<main>
<PageBanner v-if="!home" :title="title||''" :image="range?.[1]||(apps||guide?'6':resources?'3':quote?'4':'1')"/>
<BrandHome :roots="roots" v-if="home&&primary" :title="title" :t="t" :prefix="prefix" :zh="zh" :images="familyImages"/>
<div v-else class="shell inner">
 <div v-if="!home" class="crumb"><a v-for="[label,href] in crumb.slice(0,-1)" :href="href">{{label}}</a><span :title="title">{{title}}</span></div>
 <Quote v-if="quote" :lang="lang" :copy="t"/>
 <section v-else-if="category||products||brand" class="catalog-index">

   <div class="catalog-layout">
    <CatalogSidebar :prefix="prefix" :brands="brands.filter(b=>b.lang===lang)" :path="path" :roots="roots" :zh="zh" :active="category?[...ancestors(page),page].map(c=>c.code):[]"/>
    <div style="min-width:0">
     <p v-if="brand&&!paged" class="intro">{{summary}}</p>
     <p v-if="category&&!paged&&page.summary" class="intro">{{page.summary}}</p>
     <div v-if="category&&!paged&&nodes.length" class="subcats">
      <a v-for="node in nodes" :key="node.code" :href="node.path">{{node.title}} ({{node.count}}) →</a>
     </div>
     <ModelLibrary :items="direct" :t="t" :prefix="prefix" :zh="zh" :categories="categories" compare scoped-list :number="number"/>
     <CategoryNotes v-if="category&&!paged&&page.body" :body="page.body"/>
    </div>
   </div>
 </section>
 <PublishedDetail v-else-if="page" :page="page" :rows="rows" :zh="zh" :prefix="prefix" :t="t"/>
 <template v-else>
  <div :class="{split:range||guide}">
    <article><h1 v-if="home">{{title}}</h1><p class="intro">{{summary}}</p>
    <p class="prose-copy" v-if="guide||range">{{guide?.[zh?6:5]||range?.[zh?7:6]}}</p>
    <a class="cta" v-if="guide||range" :href="prefix+'/request-a-quote/'">{{t[2]}} ↗</a></article>
    <img v-if="guide||range" class="feature" :src="'/images/'+(range?.[1]||'6')+'.jpg'" :alt="range?title:''">
  </div>
  <div v-if="(resources||apps)&&primary"><a class="rule" v-for="g in guides.filter(g=>g[0].startsWith(apps?'applications/':'resources/'))" :href="prefix+'/'+g[0]+'/'">{{g[zh?2:1]}} ↗</a></div>
 </template>
 <CategoryDirectory v-if="range&&nodes.length" :nodes="nodes" :zh="zh"/>
 <ModelLibrary v-else-if="!products&&!category&&list&&(!apps&&!resources||items.length)" :items="items" :t="t" :prefix="prefix" :zh="zh" :categories="categories" :compare="!resources&&!apps" :category="page?.code||String(route.query.category||'')"/>
</div>
<section v-if="faq.length" class="shell blockspace">
 <div class="kicker">{{zh?'采购指南':'Technical support'}}</div><h2>{{zh?'常见问题':'Frequently asked questions'}}</h2>
 <details v-for="[q,a] in faq"><summary>{{q}}</summary><p>{{a}}</p></details>
</section>
</main>
<SiteFooter :prefix="prefix" :zh="zh" :t="t"/>
</template>
<style scoped>
.catalog-layout{display:grid;grid-template-columns:22% minmax(0,1fr);gap:4%}
.subcats{display:flex;gap:12px;flex-wrap:wrap;margin:18px 0}
.subcats a{border:1px solid var(--line);padding:8px 14px;color:var(--blue)}
@media(max-width:800px){.catalog-layout{grid-template-columns:100%;gap:18px}}
</style>
