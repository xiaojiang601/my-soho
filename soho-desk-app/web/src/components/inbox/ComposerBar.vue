<script setup>
/**
 * 输入区：发送语种选择 + 文案 + 发送 + 多媒体（图片/视频/语音/文件/位置/名片）。
 * 真正的发送动作由父组件通过 submit 传入（便于统一处理草稿/模板引导）。
 *
 * 键盘约定与微信一致：Enter 直接发送，⌘/Ctrl + Enter（Shift + Enter 同样放行）换行。
 * 换行必须自己插，因为带修饰键的 Enter 浏览器不会往 textarea 里塞 \n。
 *
 * 多媒体能力由父组件传入 cap（服务端 /inbox/capabilities），不在这里猜渠道支持什么。
 */
import { computed, nextTick, ref, watch } from 'vue';
import { store } from '../../stores/app.js';
import { LANG_ORDER } from '../../utils/constants.js';
import { langLabel, langLabelCn } from '../../utils/format.js';
import { toast } from '../../utils/dialog.js';

const props = defineProps({
  /** 会话 id：切换会话时把语种重置回默认值 */
  convId: { type: String, default: '' },
  peerLangLabel: { type: String, default: 'English' },
  channelConfigured: { type: Boolean, default: false },
  /** 渠道能力表：决定哪些按钮出现 */
  cap: { type: Object, default: () => ({ text: true }) },
  /** (text, target) => Promise<结果> */
  submit: { type: Function, required: true },
  /** (payload) => Promise 结果；媒体/位置/名片 */
  submitMedia: { type: Function, default: null },
  submitLocation: { type: Function, default: null },
  submitContact: { type: Function, default: null },
});
const emit = defineEmits(['done', 'error']);

const text = ref('');
const busy = ref(false);
const inputRef = ref(null);
const fileRef = ref(null);
/** auto=跟随对方语种 / raw=不翻译 / 具体语种码 */
const sendLang = ref(store.state?.settings?.translate?.outDefault || 'auto');
/** 附件：{ data, name, size, kind } 选中先预览，发送时随提交一起走 */
const pending = ref(null);
const locating = ref(false);

const sendLangOpts = computed(() => {
  const avail = store.state?.settings?.translate?.targets || LANG_ORDER;
  const codes = [...LANG_ORDER.filter((c) => avail.includes(c)), ...avail.filter((c) => !LANG_ORDER.includes(c))];
  return codes.map((c) => ({ value: c, label: langLabelCn(c) || c }));
});

const effectiveLabel = computed(() => (sendLang.value === 'auto'
  ? props.peerLangLabel
  : langLabel(sendLang.value) || '原文'));

// 切会话时回到默认值，别把上个客户选的语种带过来；顺便清掉未发的附件
watch(() => props.convId, () => {
  sendLang.value = store.state?.settings?.translate?.outDefault || 'auto';
  pending.value = null;
});

const placeholder = computed(() => `输入回复内容（中文即可，发出前会译成${sendLang.value === 'raw' ? '原文不翻译' : effectiveLabel.value}）；Enter 发送，⌘/Ctrl + Enter 换行`);

/** 能发媒体的渠道才显示附件区 */
const canMedia = computed(() => !!(props.cap?.image || props.cap?.document));
const accept = computed(() => {
  const exts = [];
  if (props.cap?.image) exts.push('.png', '.jpg', '.jpeg', '.webp', '.gif');
  if (props.cap?.video) exts.push('.mp4', '.3gp', '.mov');
  if (props.cap?.audio) exts.push('.mp3', '.ogg', '.opus', '.m4a', '.aac', '.amr', '.wav');
  if (props.cap?.document) exts.push('.pdf', '.doc', '.docx', '.xls', '.xlsx', '.csv', '.txt', '.zip', '.rar', '.7z');
  return exts.join(',');
});

const KIND_BY_EXT = {
  '.png': 'image', '.jpg': 'image', '.jpeg': 'image', '.webp': 'image', '.gif': 'image',
  '.mp4': 'video', '.3gp': 'video', '.mov': 'video',
  '.mp3': 'audio', '.ogg': 'audio', '.opus': 'audio', '.m4a': 'audio', '.aac': 'audio', '.amr': 'audio', '.wav': 'audio',
};
const extOf = (n) => (String(n).match(/\.[a-z0-9]+$/i)?.[0] || '').toLowerCase();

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

function humanSize(n) {
  const v = Number(n) || 0;
  if (v < 1024) return `${v} B`;
  if (v < 1024 ** 2) return `${(v / 1024).toFixed(0)} KB`;
  return `${(v / 1024 ** 2).toFixed(1)} MB`;
}

/* ---------------- 附件 ---------------- */

function pickFile() { fileRef.value?.click?.(); }

function onFile(e) {
  const f = e.target.files?.[0];
  e.target.value = '';          // 允许连续选同一个文件
  if (!f) return;
  if (f.size > 25 * 1024 * 1024) { toast('文件超过 25MB，请压缩后再发', 'error'); return; }
  const kind = KIND_BY_EXT[extOf(f.name)] || 'document';
  const reader = new FileReader();
  reader.onload = () => {
    pending.value = { data: String(reader.result || ''), name: f.name, size: f.size, kind };
  };
  reader.onerror = () => toast('读取文件失败', 'error');
  reader.readAsDataURL(f);
}

function clearPending() { pending.value = null; }

/** 浏览器定位：只在本机取坐标，不调用任何第三方 */
function locate() {
  if (!navigator.geolocation) { toast('当前环境不支持定位', 'error'); return; }
  if (!props.submitLocation) return;
  locating.value = true;
  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      try {
        const r = await props.submitLocation({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          name: '我的位置',
        });
        emit('done', r);
      } catch (err) { emit('error', err); } finally { locating.value = false; }
    },
    (err) => {
      locating.value = false;
      toast('取不到定位：' + (err.message || '浏览器拒绝授权'), 'error');
    },
    { enableHighAccuracy: false, timeout: 8000 },
  );
}

/* ---------------- 发送 ---------------- */

async function send() {
  const content = text.value.trim();
  if (busy.value) return;

  // 有附件：附件为主，文本框内容作为说明（caption）
  if (pending.value) {
    if (!props.submitMedia) return;
    busy.value = true;
    try {
      const r = await props.submitMedia({
        data: pending.value.data,
        name: pending.value.name,
        kind: pending.value.kind,
        caption: content,
        target: sendLang.value,
      });
      pending.value = null;
      text.value = '';
      emit('done', r);
    } catch (e) { emit('error', e); } finally { busy.value = false; }
    return;
  }

  if (!content) return;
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
    <div v-if="pending" class="attach-bar">
      <span class="ab-ico">{{ pending.kind === 'image' ? '🖼' : pending.kind === 'video' ? '🎬' : pending.kind === 'audio' ? '🎵' : '📄' }}</span>
      <span class="ab-name">{{ pending.name }}</span>
      <span class="tiny">{{ humanSize(pending.size) }}</span>
      <span class="tiny">（文本框内容会作为说明一起发出）</span>
      <div style="flex:1"></div>
      <el-button link size="small" @click="clearPending">移除</el-button>
    </div>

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

      <div v-if="canMedia" class="tools">
        <el-tooltip content="图片 / 视频 / 语音 / 文件" placement="top" :show-after="400">
          <el-button size="small" :disabled="busy" @click="pickFile">📎 附件</el-button>
        </el-tooltip>
        <el-tooltip v-if="cap.location" content="发送我的位置" placement="top" :show-after="400">
          <el-button size="small" :disabled="busy || locating" @click="locate">{{ locating ? '定位中…' : '📍 位置' }}</el-button>
        </el-tooltip>
        <input ref="fileRef" type="file" :accept="accept" hidden @change="onFile" />
      </div>

      <span class="tiny hint">
        {{ channelConfigured ? 'Enter 发送 · ⌘/Ctrl + Enter 换行' : '渠道未配置：消息会保存为草稿，不会真的发出' }}
      </span>
      <div style="flex:1"></div>
      <el-button type="primary" :disabled="busy || (!text.trim() && !pending)" @click="send">
        {{ busy ? '处理中…' : (channelConfigured ? '发送' : '存为草稿') }}
      </el-button>
    </div>
  </div>
</template>

<style scoped>
.attach-bar{ display:flex; align-items:center; gap:8px; font-size:12px; background:#f4f6f9;
  border:1px solid #e6eaef; border-radius:8px; padding:6px 10px; margin-bottom:8px }
.ab-ico{ font-size:15px }
.ab-name{ font-weight:600; max-width:280px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
.tools{ display:flex; gap:6px; flex:0 0 auto }
/* 窄屏时工具栏整体换到下一行，避免把「发送」挤出容器 */
.composer .row{ flex-wrap:wrap; row-gap:8px }
.composer .hint{ flex:0 1 auto; min-width:0 }
@media (max-width:1180px){
  .composer .lang-pick{ width:100% }
  /* 中等宽度先收起提示文字（信息量最低），给工具按钮让位 */
  .composer .hint{ display:none }
}
</style>

