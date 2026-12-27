<script setup lang="ts">
defineProps<{prefix:string,zh:boolean,t:string[]}>()
</script>
<template><footer><div class="shell row"><div><b>HUANYU GLOBAL</b><p>{{zh?'山西寰宇国际贸易有限公司':'Shanxi, China · Hydraulic components'}}</p></div>
<a :href="prefix+'/products/'">{{t[0]}}</a><a :href="prefix+'/oem-solutions/'">{{t[16]}}</a><a :href="prefix+'/resources/'">{{t[1]}}</a><a :href="prefix+'/request-a-quote/'">{{t[2]}} ↗</a></div></footer></template>
