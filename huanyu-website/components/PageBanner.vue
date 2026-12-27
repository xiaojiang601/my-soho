<script setup lang="ts">
defineProps<{title:string,image:string}>()
</script>
<template>
 <div class="page-banner">
  <img :src="'/images/'+image+'.jpg'" alt="" fetchpriority="high">
  <div class="shell"><h1>{{title}}</h1></div>
 </div>
</template>
<style scoped>
.page-banner{position:relative;isolation:isolate;background:var(--navy);color:white;display:flex;align-items:center;min-height:clamp(150px,14vw,220px);padding-block:28px}
img,.page-banner:after{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center 48%;z-index:-2}
.page-banner:after{content:'';z-index:-1;background:linear-gradient(100deg,#041d3af5,#062346c9 47%,#061b3538)}
h1{font-size:clamp(26px,3vw,44px);max-width:78%;line-height:1.2}
h1:before{content:'';display:block;background:var(--gold);width:42px;height:3px;margin-bottom:14px}
@media(max-width:600px){
 .page-banner{min-height:122px;padding-block:20px}
 h1{max-width:100%;font-size:24px;text-shadow:0 1px 6px #031632}
 .page-banner:after{background:linear-gradient(100deg,#041d3aef,#061b3585)}
}
</style>
