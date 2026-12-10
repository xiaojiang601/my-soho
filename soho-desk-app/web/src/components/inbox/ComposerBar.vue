<script setup>
/**
 * 输入区：发送语种选择 + 文案 + 发送。
 * 真正的发送动作由父组件通过 submit 传入（便于统一处理草稿/模板引导）。
 *
 * 键盘约定与微信一致：Enter 直接发送，⌘/Ctrl + Enter（Shift + Enter 同样放行）换行。
 * 换行必须自己插，因为带修饰键的 Enter 浏览器不会往 textarea 里塞 \n。
 */
import { computed, nextTick, ref, watch } from 'vue';
import { store } from '../../stores/app.js';
import { LANG_ORDER } from '../../utils/constants.js';
import { langLabel, langLabelCn } from '../../utils/format.js';

const props = defineProps({
  /** 会话 id：切换会话时把语种重置回默认值 */
  convId: { type: String, default: '' },
  peerLangLabel: { type: String, default: 'English' },
  channelConfigured: { type: Boolean, default: false },
  /** (text, target) => Promise<结果> */
  submit: { type: Function, required: true },
});
const emit = defineEmits(['done', 'error']);

const text = ref('');
const busy = ref(false);
const inputRef = ref(null);
/** auto=跟随对方语种 / raw=不翻译 / 具体语种码 */
const sendLang = ref(store.state?.settings?.translate?.outDefault || 'auto');

const sendLangOpts = computed(() => {
  const avail = store.state?.settings?.translate?.targets || LANG_ORDER;
  const codes = [...LANG_ORDER.filter((c) => avail.includes(c)), ...avail.filter((c) => !LANG_ORDER.includes(c))];
  return codes.map((c) => ({ value: c, label: langLabelCn(c) || c }));
});

const effectiveLabel = computed(() => (sendLang.value === 'auto'
  ? props.peerLangLabel
  : langLabel(sendLang.value) || '原文'));

// 切会话时回到默认值，别把上个客户选的语种带过来
watch(() => props.convId, () => {
  sendLang.value = store.state?.settings?.translate?.outDefault || 'auto';
});

const placeholder = computed(() => `输入回复内容（中文即可，发出前会译成${sendLang.value === 'raw' ? '原文不翻译' : effectiveLabel.value}）；Enter 发送，⌘/Ctrl + Enter 换行`);

/** 拿到真实的 textarea 节点（el-input 对外只暴露组件实例） */
function textareaEl() {
  const el = inputRef.value?.$el || inputRef.value;
  return el?.querySelector?.('textarea') || null;
}

/** 随内容长高，最多 140px，再多就在框内滚动 */
function autoGrow() {
  const ta = textareaEl();
  if (!ta) return;
  ta.style.height = 'auto';
  ta.style.height = `${Math.max(62, Math.min(ta.scrollHeight, 140))}px`;
}
watch(text, () => nextTick(autoGrow));

/** 在光标处插入换行，并让光标落到新行行首 */
function breakLine() {
  const ta = textareaEl();
  const v = text.value;
  const start = typeof ta?.selectionStart === 'number' ? ta.selectionStart : v.length;
  const end = typeof ta?.selectionEnd === 'number' ? ta.selectionEnd : v.length;
  text.value = `${v.slice(0, start)}\n${v.slice(end)}`;
  nextTick(() => {
    const t = textareaEl();
    if (!t) return;
    t.selectionStart = start + 1;
    t.selectionEnd = start + 1;
    autoGrow();
  });
}

/**
 * Enter 发送；⌘/Ctrl/Shift + Enter 换行。
 * 输入法组合中的回车不算（中文打字选词按回车会被误发）。
 */
function onKeydown(e) {
  if (e.key !== 'Enter') return;
  if (e.isComposing || e.keyCode === 229) return;
  e.preventDefault();
  if (e.metaKey || e.ctrlKey || e.shiftKey) breakLine();
  else send();
}

async function send() {
  const content = text.value.trim();
  if (!content || busy.value) return;
  busy.value = true;
  try {
    const result = await props.submit(content, sendLang.value);
    text.value = '';
    emit('done', result);
  } catch (e) {
    emit('error', e);
  } finally { busy.value = false; }
}
</script>

<template>
  <div class="composer">
    <el-input
      ref="inputRef"
      v-model="text" type="textarea" :rows="2" resize="none"
      :placeholder="placeholder"
      @keydown="onKeydown"
    />
    <div class="row">
      <div class="lang-pick">
        <span class="tiny">发送语种</span>
        <el-select v-model="sendLang" style="width:196px">
          <el-option :label="`跟随对方 · ${peerLangLabel}`" value="auto" />
          <el-option label="不翻译（直接发原文）" value="raw" />
          <el-option v-for="l in sendLangOpts" :key="l.value" :label="l.label" :value="l.value" />
        </el-select>
      </div>
      <span class="tiny">
        {{ channelConfigured ? 'Enter 发送 · ⌘/Ctrl + Enter 换行' : '渠道未配置：消息会保存为草稿，不会真的发出' }}
      </span>
      <div style="flex:1"></div>
      <el-button type="primary" :disabled="busy || !text.trim()" @click="send">
        {{ busy ? '翻译中…' : (channelConfigured ? '发送' : '存为草稿') }}
      </el-button>
    </div>
  </div>
</template>
