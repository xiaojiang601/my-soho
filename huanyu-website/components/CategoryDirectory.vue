<script setup lang="ts">
defineProps<{nodes:any[],zh:boolean}>()
</script>
<template>
<div class="directory">
 <section v-for="node in nodes" :key="node.code">
   <a :href="node.path" class="category-link">
    <h3>{{node.title}}</h3>
    <span>{{node.count}} {{zh?'款型号':node.count===1?'model':'models'}}　→</span>
   </a>
   <a v-for="child in node.children" :key="child.code" class="child-link" :href="child.path">{{child.title}} <span>›</span></a>
 </section>
</div>
</template>
<style scoped>
.directory{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,255px),1fr));gap:22px;margin:25px 0 48px}
.directory section{border:1px solid var(--line);border-top:3px solid var(--blue);padding:0 22px 12px}
.category-link,.child-link{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:21px 0 14px}
.category-link span{white-space:nowrap;color:var(--blue);font-size:14px}
.child-link{border-top:1px solid var(--line);padding:13px 0 4px}
.child-link span{font-size:22px;color:var(--blue)}
</style>
