<script setup lang="ts">
const props=defineProps<{prefix:string,brands:any[],path:string,roots:any[],active:string[],zh:boolean}>()
const open=ref([...props.active])
const drawer=ref<HTMLDialogElement>()
function toggle(code:string){
 open.value=open.value.includes(code)?open.value.filter(x=>x!==code):[...open.value,code]
}
</script>
<template>
<aside>
<button class="mobile" @click="drawer?.showModal()">{{zh?'浏览分类':'Browse categories'}} ＋</button>
<component v-for="mobile in [false,true]" :key="String(mobile)" :is="mobile?'dialog':'nav'" :ref="(el:any)=>{if(mobile)drawer=el}">
 <div class="caption">{{zh?'产品分类':'Product categories'}}<button v-if="mobile" @click="drawer?.close()" :aria-label="zh?'关闭':'Close'">×</button></div>
 <a class="all" :href="prefix+'/products/'">{{zh?'全部产品':'All products'}}</a>
 <section v-for="r in roots" :key="r.code">
  <div><a :href="r.path" :class="{active:active.includes(r.code)}">{{r.title}}</a>
  <button v-if="r.children.length" :aria-label="r.title" :aria-expanded="open.includes(r.code)" @click="toggle(r.code)">{{open.includes(r.code)?'−':'＋'}}</button></div>
  <ul v-show="open.includes(r.code)&&r.children.length"><li v-for="c in r.children" :key="c.code"><a :href="c.path" :aria-current="active.includes(c.code)?'page':undefined">{{c.title}}</a></li></ul>
 </section>
<template v-if="brands.length">
 <div class="caption brands">{{zh?'品牌':'Brands'}}</div>
 <a v-for="b in brands" :key="b.path" :href="b.path" :aria-current="path===b.path?'page':undefined">{{b.name}} ({{b.items.length}})</a>
 </template>
</component>
</aside>
</template>
<style scoped>
aside{background:white;border:0;padding:0}.brands{margin-top:32px}.all{border-bottom:1px solid var(--line)}
nav,dialog{display:block;color:inherit;background:white}
dialog:not([open]),.mobile{display:none}
dialog{margin:0;height:100dvh;max-height:none;width:min(340px,90vw);padding:24px;border:0}
dialog::backdrop{background:#10264280}
div{display:flex;align-items:center;justify-content:space-between}
.caption{font-weight:750;text-transform:uppercase;letter-spacing:.04em;border-bottom:2px solid var(--blue);padding-bottom:14px}
section{border-bottom:1px solid var(--line)}
a{display:block;padding:12px 0;color:var(--blue)}
button:hover{background:#edf5fc;color:var(--blue)}button{padding:10px;cursor:pointer}
ul{border-left:1px solid var(--line);padding-left:16px;margin:0 0 14px 4px}
li a{padding:6px 0;font-size:15px}
.active,[aria-current],a:hover{color:#142636;font-weight:700}
@media(min-width:801px){
 aside{position:sticky;top:76px;align-self:start;min-width:0;border-right:1px solid var(--line)}
 nav{max-height:calc(100dvh - 92px);overflow-y:auto;overscroll-behavior:contain;padding-right:18px;scrollbar-width:thin}
 a{overflow-wrap:anywhere}
}
@media(max-width:800px){nav{display:none}.mobile{display:block;color:var(--blue);border:1px solid var(--line);width:100%}}
</style>
