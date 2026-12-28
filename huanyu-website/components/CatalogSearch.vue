<script setup lang="ts">
const props=defineProps<{roots:any[],models:any[],prefix:string,scope:string,zh:boolean}>()
const all=props.prefix+'/products/'
const scopePath=ref(props.scope||all)
const query=ref(String(useRoute().query.q||''))
const focused=ref(false),active=ref(-1)
const root=computed(()=>props.roots.find(r=>r.path===scopePath.value))
const candidates=computed(()=>{
 const q=query.value.trim().toLowerCase()
 if(!q)return []
 const codes=root.value?[root.value.code,...root.value.children.map((c:any)=>c.code)]:[]
 return props.models.filter(m=>(!codes.length||codes.includes(m.facts.category))&&JSON.stringify([m.title,m.code,m.facts.brand,m.facts.series,m.facts.productType,m.facts.specs,m.summary]).toLowerCase().includes(q))
})
const matches=computed(()=>candidates.value.slice(0,6))
function track(){captureSearch(query.value,candidates.value.length,props.prefix,scopePath.value)}
watch([scopePath,query],()=>active.value=-1)
function move(delta:number){
 focused.value=true
 const size=matches.value.length
 if(size)active.value=active.value<0?(delta>0?0:size-1):(active.value+delta+size)%size
}
function submit(event:Event){
 const hit=matches.value[active.value]
 if(focused.value&&hit){event.preventDefault();track();window.location.assign(hit.path)}
}
function blur(e:FocusEvent){
 if(!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node))focused.value=false
}
</script>
<template>
<form class="catalog-search" role="search" :action="scopePath" @submit="submit" @focusout="blur" @keydown.esc="focused=false">
 <select v-model="scopePath" :aria-label="zh?'搜索范围':'Search category'">
  <option :value="all">{{zh?'全部':'All'}}</option>
  <option v-for="r in roots" :key="r.path" :value="r.path">{{r.title}}</option>
 </select>
 <input type="search" name="q" v-model="query" autocomplete="off" maxlength="100" :aria-label="zh?'搜索产品':'Search products'" :placeholder="zh?'搜索产品、型号或参数':'Search products'" @focus="focused=true" @input="focused=true" @keydown.down.prevent="move(1)" @keydown.up.prevent="move(-1)">
 <button type="submit" :aria-label="zh?'搜索':'Search'"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="10" cy="10" r="7"/><path d="m15 15 7 7"/></svg></button>
 <div v-if="focused&&matches.length" class="suggestions">
  <a v-for="(m,i) in matches" :key="m.path" :class="{picked:i===active}" :href="m.path" @click="track">{{m.title}}</a>
 </div>
</form>
</template>
<style scoped>
.catalog-search{flex:1;min-width:0;position:relative;display:grid;grid-template-columns:auto minmax(0,1fr) auto;grid-template-rows:48px auto;height:auto;border:1px solid #b9c9da;border-radius:6px;color:#131921;background:white}
.catalog-search:focus-within{box-shadow:0 0 0 3px color-mix(in srgb,var(--blue) 24%,white)}
.catalog-search select{width:clamp(70px,10vw,140px);flex:none;background:#f0f2f2;border:0;border-right:1px solid #ccc;border-radius:6px 0 0 6px;font-size:13px;color:#37424c;padding:0 8px;text-overflow:ellipsis}
.catalog-search input{border:0;outline:none;padding:0 14px;flex:1;font-size:16px}
.catalog-search button{display:grid;place-items:center;width:50px;background:var(--blue);color:white;border-radius:0 6px 6px 0}
.catalog-search button:hover{background:var(--navy)}
.suggestions{grid-column:1/-1;position:relative;background:white;border-bottom:1px solid var(--line);max-height:38dvh;overflow:auto}
.suggestions a{display:block;padding:11px 15px;font-weight:600;overflow-wrap:anywhere}
.suggestions .picked,.suggestions a:hover,.suggestions a:focus{background:#eef1f2}
@media(max-width:920px){.catalog-search{order:5;flex:1 0 100%}.catalog-search select{width:66px}.catalog-search input{padding:0 8px}.catalog-search button{width:44px}}
</style>
