<script setup lang="ts">
const props=defineProps<{number?:number,scopedList?:boolean,search?:string,items:any[],t:string[],zh:boolean,prefix:string,category?:string,categories:any[],compare:boolean}>()
const query=ref(String(useRoute().query.q||'')),category=ref(props.scopedList?'':props.category||'')
const codes=computed(()=>Array.from(new Set([...props.categories.map(p=>p.code),...props.items.map(p=>p.facts.category),category.value].filter(Boolean))))
function belongs(code:string){
 const seen=new Set()
 while(code&&!seen.has(code)){
  if(code.toLowerCase()===category.value.toLowerCase())return true
  seen.add(code);code=props.categories.find(p=>p.code===code)?.facts.category
 }
 return !category.value
}
const current=ref(query.value?1:props.number||1)
const totalPages=computed(()=>Math.ceil(results.value.length/catalogPageSize))
const catalog=ref<HTMLElement>()
function changePage(n:number){
 current.value=n
 catalog.value?.scrollIntoView({block:'start'})
}
watch(query,()=>current.value=query.value?1:props.number||1)
const results=computed(()=>props.items.filter(p=>belongs(p.facts.category)&&JSON.stringify([p.code,p.title,p.facts.series,p.facts.brand,p.facts.productType,p.facts.specs,p.summary]).toLowerCase().includes((props.search??query.value).toLowerCase().trim())))
const recordSearch=props.scopedList?useSearchStats(query,results,props.prefix):()=>{}
const visible=computed(()=>props.scopedList?results.value.slice((current.value-1)*catalogPageSize,current.value*catalogPageSize):results.value)
const filtered=computed(()=>!!query.value)
const chosen=ref<string[]>([])
const storageKey='comparison:'+useRoute().path
onMounted(()=>{
 if(!props.scopedList)return
 try{
  const saved=JSON.parse(sessionStorage.getItem(storageKey)||'[]')
  if(Array.isArray(saved))chosen.value=props.items.filter(p=>saved.includes(p.code)).slice(0,4).map(p=>p.code)
 }catch{}
})
watch(chosen,value=>{
 if(props.scopedList)try{sessionStorage.setItem(storageKey,JSON.stringify(value))}catch{}
})
const selected=computed(()=>props.items.filter(x=>chosen.value.includes(x.code)))
const keys=computed(()=>Array.from(new Set<string>(selected.value.flatMap(p=>p.facts.specs.map((s:any)=>s.name)))))
function spec(p:any,key:string){const s=p.facts.specs.find((v:any)=>v.name===key);return s?s.value+' '+s.unit:'—'}
</script>
<template><section ref="catalog" :class="{catalog:scopedList}">
<div v-if="search===undefined" class="filters"><input type="search" :aria-label="t[3]" v-model="query" @keydown.enter="recordSearch" @change="recordSearch"  :placeholder="scopedList?(zh?'在当前列表中筛选':'Filter these results'):t[3]">
<p v-if="scopedList&&results.length" aria-live="polite">{{(current-1)*catalogPageSize+1}}–{{(current-1)*catalogPageSize+visible.length}} / {{results.length}} {{zh?'款型号':'models'}}</p><select v-if="compare&&!scopedList" v-model="category" :aria-label="t[14]"><option value="">{{t[14]}}</option><option v-for="code in codes" :value="code">{{categories.find(p=>p.code===code)?.title||code}}</option></select></div>
<div v-if="chosen.length" class="compare">
<table><thead><tr><th>{{zh?'型号对比':'Compare'}}</th><th v-for="p in selected">{{p.code}}</th></tr></thead>
<tbody><tr v-for="k in keys"><th>{{k}}</th><td v-for="p in selected">{{spec(p,k)}}</td></tr></tbody></table>
<div class="actions"><a class="cta" :href="prefix+'/request-a-quote/?'+chosen.map(c=>'model='+encodeURIComponent(c)).join('&')">{{t[2]}} →</a><button @click="chosen=[]">{{zh?'清空':'Clear'}}</button></div></div>

<div :class="{cards:scopedList}">
<article v-for="p in visible" :key="p.path" class="entry">
 <a v-if="p.facts.assets?.[0]" class="thumb" :href="p.path" tabindex="-1" aria-hidden="true"><img loading="lazy" :src="'/gateway/public/files/'+p.facts.assets[0]" :alt="p.alt||p.title" @error="($event.target as HTMLElement).hidden=true"></a>
 <a v-else-if="scopedList" class="thumb placeholder" :href="p.path">{{p.code}}</a>
 <div class="entry-body"><small v-if="scopedList" :title="p.code"><a v-if="brandSlug(p.facts.brand)" :href="prefix+'/brands/'+brandSlug(p.facts.brand)+'/'">{{p.facts.brand}} · </a>{{p.code}}</small><a :href="p.path"><h3 :title="p.title">{{p.title}}</h3></a><p v-if="!scopedList">{{p.summary}}</p><small v-if="compare&&!scopedList">{{p.facts.specs.slice(0,4).map((s:any)=>s.name+' '+s.value+' '+s.unit).join(' · ')}}</small></div>
 <div v-if="compare" class="actions"><label><input type="checkbox" v-model="chosen" :value="p.code" :disabled="chosen.length>=4&&!chosen.includes(p.code)"> {{zh?'对比':'Compare'}}</label><a :href="prefix+'/request-a-quote/?model='+encodeURIComponent(p.code)">{{t[2]}}</a></div>
</article></div>
<nav class="pages" :aria-label="zh?'产品分页':'Product pages'" v-if="scopedList&&totalPages>1">
 <template v-for="(n,i) in [current-1,...Array.from({length:totalPages},(_,j)=>j+1),current+1]" :key="i">
  <template v-if="n>=1&&n<=totalPages">
   <component :is="filtered?'button':'a'" :href="filtered?undefined:n===1?$route.path:'?page='+n"
    :aria-current="current===n?'page':undefined" @click="filtered&&changePage(n)">
    {{i===0?(zh?'上一页':'Previous'):i===totalPages+1?(zh?'下一页':'Next'):n}}
   </component>
  </template>
 </template>
</nav>
<p v-if="!results.length">{{zh?'未找到匹配内容。':'No matching entries.'}} <a :href="prefix+'/request-a-quote/'">{{zh?'提交型号或图纸':'Send a model number or drawing'}} →</a></p>
</section></template>
<style scoped>
.entry-body{flex:1;min-width:0}
.thumb{flex:0 0 132px;width:132px;aspect-ratio:4/3;display:block;border:1px solid var(--line);border-radius:3px;overflow:hidden;background:#f1f5f9}
.thumb img{width:100%;height:100%;object-fit:cover;display:block}
.thumb img[hidden]{display:none}
.entry .actions{margin-left:auto}
@media(max-width:600px){.thumb{flex-basis:96px;width:96px}}
@media(max-width:920px){.entry .actions{margin-left:0}}

.catalog .filters,.pages{display:flex;flex-flow:row wrap;gap:10px;margin:0 0 16px}
.catalog .filters>*{flex:1 1 145px;min-width:0;max-width:100%}
.catalog .filters input{flex-basis:240px}
.cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:24px;margin:20px 0}
.cards .entry{flex-direction:column;align-items:stretch;padding:0 0 14px;gap:10px;overflow-wrap:anywhere}
.cards .thumb{width:100%;flex:0 0 auto;aspect-ratio:16/10;display:grid;grid-template-columns:minmax(0,1fr);place-items:center;grid-template-rows:100%;background:#f6f8fa;border:0}
.cards img{object-fit:contain}
.cards h3{font-size:17px;line-height:1.4;margin:3px 0 0}
.cards h3,.cards small{display:block;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.cards .entry-body>a{display:block}
.cards .actions{margin:0;justify-content:space-between;flex-wrap:wrap;gap:8px}
.catalog{scroll-margin-top:100px}.catalog .pages{justify-content:center;margin:36px 0}.pages>*:hover{border-color:var(--blue)}.pages>*{border-radius:5px;cursor:pointer;padding:7px 14px;border:1px solid var(--line)}
.pages [aria-current]{background:var(--blue);color:white}
@media(max-width:1060px){.cards{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:560px){.cards{grid-template-columns:100%}}

.catalog .filters{align-items:center;justify-content:space-between;margin:0 0 22px}
.catalog .filters input{max-width:360px;border-radius:6px}
.catalog .filters p{flex:0 0 auto;font-size:14px;color:var(--muted)}
.cards .thumb{overflow:hidden;border:1px solid #e1e9ef;border-radius:6px;background:white}
.cards img{transition:transform .22s}
.cards .thumb:hover img{transform:scale(1.04)}
.cards small{font-size:13px;color:var(--muted)}
.cards .actions a{padding:7px 12px;background:#edf5fc;border-radius:5px}
.cards .actions a:hover{background:var(--blue);color:white}
.cards label{cursor:pointer}
@media(max-width:920px){.catalog .filters{flex-direction:row}.catalog .filters input{width:100%}}
</style>
