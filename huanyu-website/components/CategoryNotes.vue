<script setup lang="ts">
const props=defineProps<{body:string}>()
const parts=computed(()=>props.body.split(/^## +/m).map((text,i)=>{
 const [title,...lines]=text.trim().split('\n')
 return i?{title,copy:lines.join('\n')}:{title:'',copy:text}
}))
</script>
<template>
<section v-for="(part,i) in parts" :key="i">
 <h2 v-if="part.title">{{part.title}}</h2>
 <template v-for="(block,j) in part.copy.split(/^### +/m)" :key="j">
  <details v-if="j&&block.includes('\n')"><summary>{{block.split('\n')[0]}}</summary><p>{{block.slice(block.indexOf('\n')).trim()}}</p></details>
  <p v-else-if="block.trim()">{{block.trim()}}</p>
 </template>
</section>
</template>
<style scoped>
h2{margin:36px 0 12px}p{white-space:pre-line;overflow-wrap:anywhere}summary{cursor:pointer;font-weight:600}
</style>
