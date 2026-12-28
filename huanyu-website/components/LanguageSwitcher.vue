<script setup lang="ts">

const props = defineProps<{ lang: string, links: { lang: string, path: string }[] }>()
const names: Record<string, string> = {
  en: 'English', 'zh-cn': '简体中文', vi: 'Tiếng Việt',
  id: 'Bahasa Indonesia', th: 'ไทย', ms: 'Bahasa Melayu'
}
const paths = computed(() => new Map(props.links.map(link => [link.lang, link.path])))
const codes = computed(() => [...new Set([...Object.keys(names),  ...paths.value.keys()])])
const chinese = computed(() => props.lang.startsWith('zh'))

const open = ref(false)
const host = ref<HTMLElement>()
const trigger = ref<HTMLButtonElement>()
function dismiss(event: Event) {
  if (!host.value?.contains(event.target as Node)) open.value = false
}
function escape() {
  open.value = false
  trigger.value?.focus()
}
function choose(code: string) {
  const path = paths.value.get(code) || paths.value.get('en')
  const target = new URL(path || '/', location.origin)
  if (target.origin !== location.origin) return
  if (path) {
    target.search = location.search
    target.hash = location.hash
  }
  escape()
  if (target.href !== location.href) location.assign(target.href)
}
onMounted(() => document.addEventListener('pointerdown', dismiss))
onBeforeUnmount(() => document.removeEventListener('pointerdown', dismiss))
</script>

<template>
  <div class="language" ref="host" @keydown.esc="escape" @focusout="!host?.contains($event.relatedTarget as Node) && (open=false)">
    <button class="locale-trigger" ref="trigger" :aria-expanded="open" aria-controls="locale-options" :aria-label="(chinese?'切换语言':'Language')+' · '+(names[lang] || lang)" @click="open=!open">
      <svg class="globe" width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><circle cx="10" cy="10" r="8"/><ellipse cx="10" cy="10" rx="3.6" ry="8"/><path d="M2 10h16"/></svg>
      {{ chinese ? '中文' : lang.toUpperCase() }}
      <svg class="arrow" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m3 6 5 5 5-5"/></svg>
    </button>
    <Transition name="drop">
      <div v-show="open" id="locale-options">
        <strong>{{ chinese ? '选择语言' : 'Select language' }}</strong>
        <button v-for="code in codes" :key="code" :aria-current="code===lang?'true':undefined" @click="choose(code)">
          <span :lang="code">{{ names[code] || code.toUpperCase() }}</span>
          <span v-if="code===lang" aria-hidden="true">✓</span>
          <small v-else-if="!paths.has(code)">→ English</small>
        </button>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.language{position:relative;white-space:nowrap;font-size:14px}
button{display:flex;align-items:center;gap:6px;padding:0 10px;min-height:42px;border-radius:7px;cursor:pointer}
.locale-trigger{font-weight:600;padding:0 4px}
button:hover,button:focus-visible,[aria-expanded=true]{color:var(--blue);background:color-mix(in srgb,var(--blue) 7%,white)}
#locale-options button+button{margin-top:4px}
#locale-options [aria-current]{font-weight:700;color:var(--blue);background:transparent}
[aria-expanded=true] .arrow{transform:rotate(180deg)}
#locale-options{position:absolute;right:0;top:calc(100% + 8px);z-index:30;width:min(256px,92vw);max-height:calc(100dvh - 80px);overflow:auto;background:white;padding:8px;border:1px solid var(--line);border-radius:12px;box-shadow:0 12px 36px #10294424}
strong{display:block;margin:4px 10px 6px;padding-bottom:10px;border-bottom:1px solid var(--line);font-size:13px}
#locale-options button{width:100%;justify-content:space-between}
small{font-size:12px;color:#576779}
@media(max-width:1170px){.globe{display:none}}
@media(max-width:620px){.language{position:static}#locale-options{top:100%}}
</style>
