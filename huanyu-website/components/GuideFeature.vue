<script setup lang="ts">
const {zh,slug,prefix}=defineProps<{zh:boolean,slug:string,prefix:string,summary:string,body:string,image:string}>()
const about=slug==='about-us',oem=slug==='oem-solutions'
const name=about?(zh?'山西寰宇国际贸易有限公司':'Huanyu Global'):oem?(zh?'图纸与配套要求':'Drawings & sourcing requirements'):(zh?'选型要点':'Selection notes')
const steps=zh?[
 ['确认型号','提供零件编号、设备型号或铭牌照片。','products'],
 ['核对接口','标明关键尺寸、接口和图纸版本。','resources'],
 ['提交需求','填写所需数量和目的国，可附图纸。','request-a-quote']
]:[
 ['Identify the part','Find the model or use a photo of the nameplate.','products'],
 ['Check the interface','Compare dimensions, ports and drawing revisions.','resources'],
 ['Send an inquiry','Include the quantity, destination and drawings.','request-a-quote']
]
</script>
<template>
<section class="feature-row">
 <div>
  <h2>{{name}}</h2>
  <p class="intro">{{summary}}</p>
  <p class="prose-copy">{{body}}</p>
  <div class="actions"><a class="cta" :href="prefix+'/request-a-quote/'">{{zh?'获取报价':'Request a quote'}}</a>
  <a class="browse" :href="prefix+'/products/'">{{zh?'查看产品':'View products'}} →</a></div>
 </div>
 <img :src="'/images/'+image+'.jpg'" alt="">
</section>
<section v-if="about||oem" class="steps">
 <a v-for="(step,i) in steps" :key="i" :href="prefix+'/'+step[2]+'/'">
  <b>0{{i+1}}</b><div><h3>{{step[0]}} ↗</h3><p>{{step[1]}}</p></div>
 </a>
</section>
</template>
<style scoped>
.feature-row{display:grid;grid-template-columns:1.1fr 1fr;align-items:center;gap:5%;background:#f4f6f6;border-radius:12px;overflow:hidden}
.feature-row>div{padding:clamp(20px,3vw,44px)}
.feature-row img{object-fit:cover;height:100%;max-height:470px;width:100%;min-height:280px}
.feature-row h2{margin-bottom:14px}
.feature-row .intro{color:#192937;font-weight:600}
.browse{color:var(--blue);font-weight:600;font-size:14px;padding:8px}
.steps{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:20px;margin-top:28px}
.steps a{display:flex;gap:16px;border:1px solid var(--line);border-radius:10px;padding:24px}
.steps b{font-size:18px;border-bottom:3px solid var(--gold);align-self:start}
.steps p{margin:8px 0 0;font-size:15px}
@media(max-width:850px){.feature-row,.steps{grid-template-columns:100%;gap:12px}.feature-row img{height:200px;min-height:0}.steps a{padding:16px}}
</style>
