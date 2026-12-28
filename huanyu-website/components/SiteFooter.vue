<script setup lang="ts">
import {sections} from '~/utils/library'
defineProps<{prefix:string,zh:boolean,t:string[]}>()
</script>
<template>
<a href="#" class="jump-top">{{zh?'返回顶部':'Back to top'}} ↑</a>
<footer>
 <div class="shell foot">
  <div class="company"><a class="footer-logo" :href="prefix+'/'"><img src="/images/logo.png" width="172" height="47" alt="Huanyu Global"></a><p>{{zh?'山西寰宇国际贸易有限公司':'Shanxi, China · Hydraulic components'}}</p></div>
  <div><b>{{t[0]}}</b><a v-for="s in sections" :key="s[0]" :href="prefix+'/range/'+s[0]+'/'">{{s[zh?3:2]}}</a></div>
  <div><b>{{zh?'采购支持':'Buyer support'}}</b><a :href="prefix+'/applications/'">{{zh?'行业应用':'Applications'}}</a><a :href="prefix+'/resources/'">{{t[1]}}</a><a :href="prefix+'/oem-solutions/'">{{zh?'配套服务':'OEM solutions'}}</a></div>
  <div><b>{{zh?'联系我们':'Get in touch'}}</b><a :href="prefix+'/about-us/'">{{zh?'关于我们':'About us'}}</a><a :href="prefix+'/request-a-quote/'">{{t[2]}} ↗</a></div>
 </div>
</footer>
</template>
<style scoped>
.foot{display:grid;grid-template-columns:1.6fr 1fr 1fr 1fr;gap:24px}
.company .footer-logo{width:fit-content;margin:0 0 16px}
.footer-logo img{width:172px;height:auto;filter:brightness(0) invert(1)}
b{font-size:16px}
a:not(.jump-top){display:block;color:#e3e7ec;margin-top:10px}
@media(max-width:780px){.foot{grid-template-columns:1fr 1fr}.company{grid-column:1/-1}}
</style>
