<script setup lang="ts">
const {zh,prefix,t,links,lang,model,roots}=defineProps<{zh:boolean,prefix:string,t:string[],links:any[],lang:string,model?:string,roots:any[]}>()
const open=ref(false)
const nav=[['applications',zh?'行业应用':'Applications'],['resources',t[1]],['about-us',zh?'关于我们':'About us']]
</script>
<template>

 <div class="strip"><div class="shell row"><span>{{zh?'寰宇国际　·　液压设备与零部件':'HUANYU GLOBAL　 /　 HYDRAULIC EQUIPMENT'}}</span>
 <div class="row"><a v-for="l in links" :key="l.lang" :href="l.path" :lang="l.lang" :class="{active:l.lang===lang}">{{l.lang.startsWith('zh')?'中文':l.lang.toUpperCase()}}</a></div></div></div>
<header @keydown.esc="open=false">
 <div class="shell row head"><a :href="prefix+'/'"><img class="logo" src="/images/logo.png" alt="Huanyu Global" width="176" height="48"></a>
 <nav :class="{open}"><ProductMenu :roots="roots" :title="t[0]!" :prefix="prefix" :zh="zh"/><a v-for="[path,text] in nav" :href="prefix+'/'+path+'/'">{{text}}</a></nav>
 <a class="cta" :href="prefix+'/request-a-quote/'+(model?'?model='+encodeURIComponent(model):'')">{{t[2]}}　↗</a>
 <button class="mobile" @click="open=!open" :aria-expanded="open" aria-label="Menu">{{open?'×':'☰'}}</button></div>
</header>
</template>
