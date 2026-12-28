<script setup lang="ts">
import {guides} from '~/utils/library'
const props=defineProps<{apps:boolean,items:any[],zh:boolean,prefix:string,primary:boolean}>()
const zh=props.zh
const query=ref(''),filter=ref('')
const labels:Record<string,string>=zh?{guide:'选型指南',industry:'设备应用',articles:'技术文章',pages:'资料清单',solutions:'应用方案'}:{guide:'Guides',industry:'Equipment',articles:'Articles',pages:'Checklists',solutions:'Solutions'}
const cards=[
 ...guides.filter(g=>props.primary&&g[0].startsWith(props.apps?'applications/':'resources/')).map((g,i)=>({
   kind:props.apps?'industry':'guide',path:props.prefix+'/'+g[0]+'/',title:g[zh?2:1],summary:g[zh?4:3],image:props.apps?[5,3,6][i]:2
 })),
 ...props.items.map(p=>({kind:p.kind,path:p.path,title:p.title,summary:p.summary,image:p.kind==='articles'?3:p.kind==='pages'?4:1}))
]
const groups=Array.from(new Set(cards.map(c=>c.kind)))
const results=computed(()=>cards.filter(c=>(!filter.value||c.kind===filter.value)&&(c.title+' '+c.summary).toLowerCase().includes(query.value.trim().toLowerCase())))
</script>
<template>
<section class="hub">
 <div class="hub-tools">
  <div class="pills" v-if="groups.length>1"><button v-for="key in ['',...groups]" :key="key" :aria-pressed="filter===key" @click="filter=key">{{labels[key]||(zh?'全部':'All')}}</button></div>
  <input v-model="query" type="search" :placeholder="zh?'搜索当前栏目':'Search this section'" :aria-label="zh?'搜索当前栏目':'Search this section'">
 </div>
 <div class="stories">
  <a v-for="c in results" :key="c.path" :href="c.path">
   <img :src="'/images/'+c.image+'.jpg'" alt="">
   <div class="blurb">
    <small>{{labels[c.kind]}}</small>
    <h2>{{c.title}}</h2>
    <p>{{c.summary}}</p>
    <span>{{zh?'查看详情':'Read more'}} →</span>
   </div>
  </a>
 </div>
 <p v-if="!results.length">{{zh?'未找到匹配内容':'No matching entries'}} <button @click="query='';filter=''">{{zh?'重置':'Reset'}}</button></p>
</section>
</template>
<style scoped>
.hub-tools,.pills{display:flex;align-items:center;flex-wrap:wrap;gap:10px}
.hub-tools{justify-content:space-between;margin:20px 0}
.hub-tools input{max-width:310px;padding:10px 14px;font-size:15px}
button{padding:8px 17px;border:1px solid #ccd1d3;border-radius:22px;font-size:14px}
button[aria-pressed=true]{background:#232f3e;color:white;border-color:#232f3e}
button:hover{border-color:var(--gold)}
.stories{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:22px}
.stories a{border:1px solid var(--line);border-radius:10px;overflow:hidden;display:flex;flex-direction:column;background:white}
.stories a:hover{box-shadow:0 5px 18px #12263a20}
img{width:100%;aspect-ratio:2.3;object-fit:cover}
.blurb{padding:20px;display:flex;flex:1;flex-direction:column;align-items:start}
small{font-weight:700;color:#795222;background:#fff1d9;border-radius:4px;padding:3px 9px;font-size:12px}
h2{font-size:21px;line-height:1.25;margin:14px 0 0}
p{font-size:15px}
span{color:var(--blue);font-size:14px;font-weight:bold;margin-top:auto;padding-top:6px}
@media(max-width:960px){.stories{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:620px){.stories{grid-template-columns:100%}.hub-tools input{max-width:none}.pills{gap:5px}button{padding:7px 11px}.blurb{padding:16px}}
</style>
