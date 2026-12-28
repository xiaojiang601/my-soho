<script setup lang="ts">
defineProps<{roots:any[],title:string,prefix:string,zh:boolean}>()
const active=ref(false),host=ref<HTMLElement>(),trigger=ref<HTMLButtonElement>()
let timer:ReturnType<typeof setTimeout>
function enter(e:PointerEvent){
 clearTimeout(timer)
 if(e.pointerType==='mouse'&&window.matchMedia('(min-width:1021px)').matches)active.value=true
}
function leave(e:PointerEvent){
 if(e.pointerType==='mouse')timer=setTimeout(()=>active.value=false,160)
}
function closeAway(e:Event){
 if(!host.value?.contains(e.target as Node))active.value=false
}
function escape(){active.value=false;trigger.value?.focus()}
onMounted(()=>{document.addEventListener('pointerdown',closeAway);document.addEventListener('focusin',closeAway)})
onBeforeUnmount(()=>{clearTimeout(timer);document.removeEventListener('pointerdown',closeAway);document.removeEventListener('focusin',closeAway)})
</script>
<template>
<div class="product-menu" ref="host" @pointerenter="enter" @pointerleave="leave" @keydown.esc="escape">
 <div class="product-trigger" :class="{active}">
  <a :href="prefix+'/products/'">{{title}}</a>
  <button v-if="roots.length" ref="trigger" type="button" :aria-label="zh?'产品分类':'Product categories'" :aria-expanded="active" aria-controls="category-panel" @click="active=!active" @keydown.down.prevent="active=true">
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m3 6 5 5 5-5"/></svg>
  </button>
 </div>
 <Transition name="drop">
 <div v-if="roots.length" v-show="active" class="mega" id="category-panel">
  <div class="columns">
   <div v-for="root in roots" :key="root.code">
    <a class="parent" :href="root.path">{{root.title}}</a>
    <a v-for="c in root.children" :key="c.code" class="leaf" :href="c.path">{{c.title}}</a>
   </div>
  </div>
  <a class="all" :href="prefix+'/products/'">{{zh?'查看全部产品':'View all products'}}　→</a>
 </div>
 </Transition>
</div>
</template>
<style scoped>
.product-trigger{display:flex;align-items:center;position:relative}
.product-trigger button{padding:4px 5px;display:grid;place-items:center}
.product-trigger.active,.product-trigger.active a,.mega a:hover{color:var(--blue)}
.active svg{transform:rotate(180deg)}
.mega{position:absolute;inset:calc(50% + 28px) 0 auto;z-index:20;background:#fff;border:1px solid #dce1e7;box-shadow:0 12px 30px #05162c24;padding:26px 32px 18px}
.mega:before{content:'';position:absolute;inset:-18px 0 100%}
.product-trigger.active:after{content:'';position:absolute;top:calc(50% + 21px);left:43%;width:14px;height:14px;transform:rotate(45deg);border:1px solid #dce1e7;border-right:none;border-bottom:none;background:white;z-index:21;pointer-events:none}
.columns{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,165px),1fr));gap:24px;max-height:55vh;overflow:auto}
.mega a{display:block;overflow-wrap:anywhere}
.parent{font-weight:700;text-transform:uppercase;line-height:1.4;font-size:14px;padding:5px 0 14px}
.leaf{font-size:15px;font-weight:400;color:#576779;border-top:1px solid #e6e9ed;padding:13px 0}
.all{margin-top:14px;border-top:1px solid #e6e9ed;padding-top:14px;color:var(--blue);font-size:14px}
@media(max-width:1020px){
.product-trigger{justify-content:space-between}
.product-trigger button{width:44px;height:38px;background:#f2f5f8}
.product-trigger.active:after,.mega:before{display:none}
.mega{position:static;box-shadow:none;border:0;padding:10px 0}
.columns{grid-template-columns:1fr;gap:8px;max-height:none}
.leaf{padding:10px 16px}
.parent{padding:8px 0}
}
</style>
