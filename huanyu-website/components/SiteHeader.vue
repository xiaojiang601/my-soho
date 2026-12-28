<script setup lang="ts">
const props=defineProps<{zh:boolean,prefix:string,t:string[],links:any[],lang:string,model?:string,roots:any[],models:any[],scope:string}>()
const open=ref(false)
const search=ref<HTMLDialogElement>()
const nav=[['applications',props.zh?'行业应用':'Applications'],['resources',props.t[1]],['oem-solutions',props.zh?'配套服务':'OEM solutions'],['about-us',props.zh?'关于我们':'About us']]
const path=useRoute().path
function find(){
 open.value=false
 search.value?.showModal()
 search.value?.querySelector('input')?.focus()
}
function shortcut(e:KeyboardEvent){
 if(e.key!=='/'||e.metaKey||e.altKey||e.ctrlKey||search.value?.open||(e.target as HTMLElement)?.closest?.('input,textarea,select,[contenteditable]'))return
 e.preventDefault()
 find()
}
onMounted(()=>window.addEventListener('keydown',shortcut))
onBeforeUnmount(()=>window.removeEventListener('keydown',shortcut))
</script>
<template>
<header @keydown.esc="open=false">
 <div class="shell topbar">
  <a class="identity" :href="prefix+'/'"><img src="/images/logo.png" alt="Huanyu Global" width="150" height="41"></a>
  <nav id="main-navigation" :class="{expanded:open}">
   <a :href="prefix+'/'" :aria-current="path===prefix+'/'?'page':undefined">{{zh?'首页':'Home'}}</a>
   <ProductMenu :roots="roots" :title="t[0]!" :prefix="prefix" :zh="zh"/>
   <a v-for="[slug,text] in nav" :key="slug" :href="prefix+'/'+slug+'/'" :aria-current="path===prefix+'/'+slug+'/'?'page':undefined">{{text}}</a>
   <a class="mobile-contact" :href="prefix+'/request-a-quote/'">{{t[2]}}</a>
  </nav>
  <button class="find" aria-haspopup="dialog" :aria-label="zh?'搜索产品':'Search products'" aria-keyshortcuts="/" @click="find">
   <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 7 7"/></svg>
   <span>{{zh?'搜索':'Search'}}</span>
  </button>
  <LanguageSwitcher :lang="lang" :links="links" @click="open=false"/>
  <a class="cta" :href="prefix+'/request-a-quote/'+(model?'?model='+encodeURIComponent(model):'')">{{t[2]}}</a>
  <button class="toggle" @click="open=!open" :aria-expanded="open" aria-controls="main-navigation" :aria-label="zh?'菜单':'Menu'">{{open?'×':'☰'}}</button>
 </div>
 <button v-if="open" class="veil" @click="open=false" aria-label="Close"/>
 <dialog ref="search" @keydown.esc.prevent.stop="search?.close()" aria-labelledby="search-title" @click.self="search?.close()">
  <div class="panel">
   <div class="row"><h2 id="search-title">{{zh?'搜索产品':'Search products'}}</h2><button class="close" @click="search?.close()" :aria-label="zh?'关闭':'Close'">×</button></div>
   <CatalogSearch :roots="roots" :models="models" :prefix="prefix" :scope="scope" :zh="zh"/>
   <div class="shortcuts"><a v-for="r in roots" :key="r.path" :href="r.path">{{r.title}} →</a></div>
  </div>
 </dialog>
</header>
</template>
<style scoped>
header{color:var(--navy);box-shadow:0 1px 0 #102f4917}
.topbar,nav,.find{display:flex;align-items:center}
.topbar{position:relative;gap:clamp(14px,1.65vw,28px);height:72px}
.identity{margin-right:auto;flex:none}
.identity img{width:148px;height:42px;object-fit:contain}
nav{gap:clamp(16px,1.8vw,32px);font-size:15px;white-space:nowrap}
@media(min-width:1021px){
 nav{height:100%}
 nav>a{display:flex;align-items:center;height:100%}
 nav>a:hover,nav>a[aria-current]{box-shadow:inset 0 -3px var(--gold)}
}
.find{gap:7px;font-size:14px;font-weight:600;padding:9px;color:var(--blue)}
.find:hover{background:color-mix(in srgb,var(--blue) 7%,white);border-radius:5px}
.cta{font-size:14px;padding:12px 18px;white-space:nowrap}
.toggle,.veil,.mobile-contact{display:none}
dialog{position:fixed;inset:0;margin:12vh auto auto;width:min(760px,94%);border:0;padding:0;border-radius:10px;color:inherit;max-height:80dvh}
dialog::backdrop{background:#031c38a8}
.panel{padding:clamp(18px,4vw,36px)}
.panel h2{font-size:24px;margin:0}
.panel .row{margin-bottom:22px}
.close{font-size:28px;width:36px}
.shortcuts{display:flex;flex-wrap:wrap;gap:12px 22px;margin-top:22px;color:var(--blue);font-size:14px}
@media(max-width:1170px){.find span{display:none}.identity img{width:122px}nav{font-size:14px;gap:14px}.topbar{gap:12px}}
@media(max-width:1020px){
 .topbar{height:64px}
 .toggle,.mobile-contact{display:block}
 .toggle{font-size:24px}
 nav{display:none}
 nav.expanded{display:grid;position:absolute;top:100%;left:0;right:0;gap:0;padding:12px 22px;background:white;max-height:calc(100dvh - 76px);overflow:auto;z-index:3}
 nav>a{padding:13px 0;border-bottom:1px solid var(--line)}
 nav>a[aria-current]{border-color:var(--gold)}
 nav :deep(.mega){position:static;padding:10px;box-shadow:none;border:none}
 nav :deep(.product-trigger){justify-content:space-between;padding:6px 0}
 nav :deep(.product-trigger:after){display:none}
 .veil{display:block;position:fixed;inset:64px 0 0;background:#04193280}
}
@media(max-width:620px){.topbar{gap:10px}.cta{display:none}.identity img{width:112px}.find span{display:inline}.find{padding:8px 2px;gap:4px}}
@media(max-width:370px){.find span{display:none}}
</style>
