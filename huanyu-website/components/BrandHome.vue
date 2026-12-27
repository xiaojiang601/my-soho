<script setup lang="ts">
import {sections,guides,family} from '~/utils/library'
const props=defineProps<{roots:any[],zh:boolean,prefix:string,t:string[],title:string,images?:Record<string,string>}>()
function target(key:string){
 const matches=props.roots.filter(p=>family(p)===key)
 if(matches.length>1){
   const explicit=matches.find(p=>[p.title,p.code,p.facts.categoryName].join(' ').match(/components|spares|配件|备件/i))
   if(key==='components'&&explicit)return explicit.path
 }
 return matches.length===1?matches[0].path:props.prefix+'/products/'
}
</script>
<template>
<section class="hero">
 <img src="/images/1.jpg" fetchpriority="high" width="1600" height="900" alt="">
 <div class="shell"><div class="kicker">{{zh?'液压设备与零部件':'Hydraulic equipment'}}</div>
 <h1>{{title}}</h1>
 <p>{{zh?'按型号、图纸或铭牌查找液压泵、控制阀和动力单元。':'Find pumps, control valves and power units by model number, drawing or nameplate.'}}</p>
 <div class="actions"><a class="cta" :href="prefix+'/products/'">{{zh?'浏览产品':'Explore products'}}　→</a><a class="outline" :href="prefix+'/request-a-quote/'">{{zh?'发送图纸':'Send a drawing'}}　↗</a></div></div>
</section>
<section class="shell blockspace">
 <div class="heading"><div><div class="kicker">{{zh?'产品分类':'Product range'}}</div><h2>{{zh?'液压产品系列':'Hydraulic components'}}</h2></div><a :href="prefix+'/products/'">{{zh?'全部产品':'View all products'}} →</a></div>
 <div class="families"><a v-for="f in sections" :href="target(f[0])"><img :src="images?.[f[0]]||'/images/'+f[1]+'.jpg'" :alt="f[zh?3:2]" width="1000" height="1000"><h3>{{f[zh?3:2]}} <span>↗</span></h3><p>{{f[zh?5:4]}}</p></a></div>
</section>
<section class="pale"><div class="shell split blockspace"><img src="/images/6.jpg" alt="" loading="lazy" width="1600" height="900">
<div><div class="kicker">{{zh?'配套与替换':'OEM & replacement'}}</div><h2>{{zh?'从设备工况开始选型':'Start with the machine'}}</h2>
<p>{{zh?'按设备工况核对接口、流量和安装尺寸。':'Check the drive interface, operating conditions and installation dimensions for your application.'}}</p>
<a v-for="g in guides.slice(0,3)" class="rule" :href="prefix+'/'+g[0]+'/'">{{g[zh?2:1]}} <span>→</span></a></div></div></section>
</template>
