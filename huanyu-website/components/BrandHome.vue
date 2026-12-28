<script setup lang="ts">
import {sections,guides,family} from '~/utils/library'
const props=defineProps<{resources:any[],roots:any[],zh:boolean,prefix:string,t:string[],title:string}>()
function target(key:string){
 const matches=props.roots.filter(p=>family(p)===key)
 if(matches.length>1){
   const explicit=matches.find(p=>[p.title,p.code,p.facts.categoryName].join(' ').match(/components|spares|配件|备件/i))
   if(key==='components'&&explicit)return explicit.path
 }
 return matches.length===1?matches[0].path:props.prefix+'/products/'
}
const reading=[
 ...guides.filter(g=>g[0].startsWith('resources/')).map(g=>({path:props.prefix+'/'+g[0]+'/',title:g[props.zh?2:1],summary:g[props.zh?4:3]})),
 ...props.resources.slice(0,2)
]
</script>
<template>
<div class="home-catalog">
<section class="hero">
 <img src="/images/1.jpg" fetchpriority="high" width="1600" height="900" alt="">
 <div class="shell"><div class="kicker">{{zh?'寰宇国际 · 液压设备与零部件':'Huanyu Global · Hydraulics'}}</div>
 <h1>{{title}}</h1>
 <p>{{zh?'按型号、图纸或铭牌查找液压泵、控制阀和动力单元。':'Find pumps, control valves and power units by model number, drawing or nameplate.'}}</p>
 <div class="actions"><a class="cta" :href="prefix+'/products/'">{{zh?'浏览产品':'Explore products'}}　→</a><a class="outline" :href="prefix+'/request-a-quote/'">{{zh?'发送图纸':'Send a drawing'}}　↗</a></div></div>
</section>
<section class="shell company-section" :aria-label="zh?'产品系列':'Product range'">
 <div class="heading"><div><div class="kicker">01 / {{zh?'产品中心':'Product range'}}</div><h2>{{zh?'液压产品系列':'Hydraulic components'}}</h2></div><a :href="prefix+'/products/'">{{zh?'全部产品':'All products'}} →</a></div>
 <div class="families">
  <a v-for="f in sections" :key="f[0]" :href="target(f[0])">
   <div class="family-image"><img :src="'/images/'+f[1]+'.jpg'" :alt="f[zh?3:2]" width="1000" height="1000"></div>
   <h3>{{f[zh?3:2]}} <span>→</span></h3>
   <p>{{f[zh?5:4]}}</p>
  </a>
 </div>
</section>
<section class="pale"><div class="shell split company-section">
 <img src="/images/6.jpg" alt="" loading="lazy" width="1600" height="900">
 <div><div class="kicker">02 / {{zh?'关于我们':'About us'}}</div>
 <h2>{{zh?'山西寰宇国际贸易有限公司':'Huanyu Global'}}</h2>
 <p>{{zh?'我们立足山西，为海外客户采购液压泵、阀、动力单元及替换件。通过设备铭牌和图纸，与供货伙伴一起核对型号、安装接口和技术要求。':'Based in Shanxi, China, we source hydraulic components for international buyers. We work with supply partners to check model codes, mounting dimensions and technical requirements against your drawings and nameplate photos.'}}</p>
 <a class="more" :href="prefix+'/about-us/'">{{zh?'了解公司':'About our company'}} →</a></div>
</div></section>
<section class="shell company-section split">
 <div><div class="kicker">03 / {{zh?'行业应用':'Applications'}}</div><h2>{{zh?'按设备工况选型':'Find parts by application'}}</h2>
 <a v-for="g in guides.slice(0,3)" :key="g[0]" class="rule" :href="prefix+'/'+g[0]+'/'">{{g[zh?2:1]}} <span>→</span></a>
 <a class="more" :href="prefix+'/applications/'">{{zh?'全部应用方案':'All applications'}} →</a></div>
 <img src="/images/5.jpg" loading="lazy" alt="" width="1000" height="720">
</section>
<section class="pale"><div class="shell company-section">
 <div class="heading"><div><div class="kicker">04 / {{zh?'技术资料':'Resources'}}</div><h2>{{zh?'采购与选型指南':'Sourcing guides'}}</h2></div><a :href="prefix+'/resources/'">{{zh?'资料中心':'All resources'}} →</a></div>
 <div class="read-links">
  <a v-for="r in reading" :key="r.path" :href="r.path"><h3>{{r.title}} →</h3><p>{{r.summary}}</p></a>
 </div>
</div></section>
</div>
</template>
