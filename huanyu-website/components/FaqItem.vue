<script setup lang="ts">
defineProps<{question?: string, answer?: string}>()
const expanded = ref(false)
const id = useId()
</script>

<template>
  <div class="faq-item">
    <button type="button" :aria-expanded="expanded" :aria-controls="id" @click="expanded = !expanded">
      {{ question }}
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="m3 6 5 5 5-5"/></svg>
    </button>
    <div :id="id" class="answer" :aria-hidden="!expanded" :inert="!expanded">
      <div><p>{{ answer }}</p></div>
    </div>
  </div>
</template>

<style scoped>
.faq-item{max-width:960px;border-bottom:1px solid var(--line)}
button{display:flex;align-items:center;justify-content:space-between;gap:16px;width:100%;font-size:17px;font-weight:600;text-align:left;color:var(--navy);padding:22px 0;cursor:pointer}
svg{flex:none}
[aria-expanded=true] svg{transform:rotate(180deg)}
.answer{display:grid;grid-template-rows:0fr;opacity:0}
.answer[aria-hidden=false]{grid-template-rows:1fr;opacity:1}
.answer>div{min-height:0;overflow:hidden}
p{margin:0;padding:0 0 22px}
@media(prefers-reduced-motion:no-preference){
 .answer{transition:grid-template-rows .25s ease-in-out,opacity .2s}
 svg{transition:transform .25s}
}
</style>
