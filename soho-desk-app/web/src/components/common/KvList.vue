<script setup>
/**
 * 通用 label-value 字段列表。
 * 只负责「左标签 / 右取值」的排版与颜色语义，字段来自哪里由调用方决定。
 * tone: ok | warn | danger | accent | mut（与 utils/status.js 的 toneOf() 对齐）
 */
defineProps({
  items: { type: Array, default: () => [] },
  /** 标签列宽度（px），窄栏用小值、详情页放大 */
  labelWidth: { type: Number, default: 56 },
});

/** 空值显示为灰色破折号，有值时按语义上色 */
function ddClass(it) {
  if (!it.value) return 'kv-mut';
  return it.tone ? `kv-${it.tone}` : '';
}
</script>

<template>
  <dl class="kv" :style="{ '--kw': labelWidth + 'px' }">
    <div v-for="it in items" :key="it.label" class="kv-row">
      <dt>{{ it.label }}</dt>
      <dd :class="[ddClass(it), it.mono && 'num']">{{ it.value || '—' }}</dd>
    </div>
  </dl>
</template>

<style scoped>
.kv{margin:0;display:grid}
.kv-row{display:grid;grid-template-columns:var(--kw) 1fr;gap:8px;padding:4px 0;border-bottom:1px dashed var(--bd2)}
.kv-row:last-child{border-bottom:0}
.kv-row dt{font-size:11.5px;color:var(--mut);line-height:1.65}
.kv-row dd{margin:0;font-size:12.5px;color:var(--ink);line-height:1.65;word-break:break-word;min-width:0}
.kv-row dd.kv-mut{color:var(--mut)}
.kv-row dd.kv-ok{color:var(--ok);font-weight:600}
.kv-row dd.kv-warn{color:var(--warn);font-weight:600}
.kv-row dd.kv-danger{color:var(--dan);font-weight:600}
.kv-row dd.kv-accent{color:#1a5fbf;font-weight:600}
</style>
