<script setup>
/**
 * 消息流：气泡（原文）+ 译文块 + 补译入口。
 * 自动滚动到底部由组件自己负责，新增消息时父组件不需要再传 ref。
 */
import { nextTick, ref, watch } from 'vue';
import { fmtTime } from '../../utils/date.js';
import { langLabel } from '../../utils/format.js';

const props = defineProps({
  messages: { type: Array, default: () => [] },
  missingCount: { type: Number, default: 0 },
  fixing: { type: Boolean, default: false },
});
const emit = defineEmits(['translate', 'fix']);

const bodyEl = ref(null);

/** 译文标签：模板自带中文对照的不走模型，单独标出来 */
function transLabel(m) {
  const t = m.translation;
  if (!t) return '';
  if (t.provider === 'template') return '模板中文对照';
  if (t.mocked) return 'MOCK 占位';
  const toLabel = langLabel(t.target) || '中文';
  const from = t.detectedLabel || langLabel(t.detected);
  const suffix = t.auto ? ' · 自动' : '';
  return from ? `${from} → ${toLabel}${suffix}` : `自动译为${toLabel}`;
}

function scrollBottom() {
  nextTick(() => { if (bodyEl.value) bodyEl.value.scrollTop = bodyEl.value.scrollHeight; });
}

watch(() => props.messages.length, scrollBottom, { immediate: true });
defineExpose({ scrollBottom });
</script>

<template>
  <div ref="bodyEl" class="thread-body">
    <div v-if="missingCount" class="fixbar">
      有 {{ missingCount }} 条消息还没有中文译文
      <button class="tbtn" :disabled="fixing" @click="emit('fix')">{{ fixing ? '补译中…' : '一键补译' }}</button>
    </div>

    <div v-for="m in messages" :key="m.id" class="msg" :class="m.dir">
      <div class="bubble" :class="{ draft: m.status === 'draft', tpl: m.kind === 'template' }">
        <span v-if="m.kind === 'template'" class="ttag">模板消息</span>
        {{ m.text }}
        <div v-if="m.translation" class="trans" :class="{ mock: m.translation.mocked }">
          <span class="tag">{{ transLabel(m) }}</span>
          {{ m.translation.text }}
        </div>
      </div>
      <div class="msg-meta">
        <span>{{ fmtTime(m.ts) }}</span>
        <span v-if="m.status === 'draft'" style="color:#8a5a00">未发送</span>
        <span v-if="m.status === 'draft' && m.error" class="tiny" style="max-width:320px">{{ m.error }}</span>
        <button v-if="m.translation?.mocked || m.translationError" class="tbtn" @click="emit('translate', m)">
          重新翻译
        </button>
      </div>
    </div>

    <div v-if="!messages.length" class="empty"><b>还没有消息</b>等对方发来，或点左上「模拟入站」</div>
  </div>
</template>
