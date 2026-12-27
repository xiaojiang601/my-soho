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
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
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
  /** (payload) => Promise 结果；媒体/位置/名片/交互菜单 */
  submitMedia: { type: Function, default: null },
  submitLocation: { type: Function, default: null },
  submitContact: { type: Function, default: null },
  submitInteractive: { type: Function, default: null },
});
const emit = defineEmits(['done', 'error']);

const text = ref('');
const busy = ref(false);
const inputRef = ref(null);
const fileRef = ref(null);
const stickerRef = ref(null);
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

// 切会话时回到默认值，别把上个客户选的语种带过来；顺便清掉未发的附件与进行中的录音
watch(() => props.convId, () => {
  sendLang.value = store.state?.settings?.translate?.outDefault || 'auto';
  pending.value = null;
  if (recording.value) stopRecording();
});

const placeholder = computed(() => `输入回复内容（中文即可，发出前会译成${sendLang.value === 'raw' ? '原文不翻译' : effectiveLabel.value}）；Enter 发送，⌘/Ctrl + Enter 换行`);

/** 能发媒体的渠道才显示附件区 */
const canMedia = computed(() => !!(props.cap?.image || props.cap?.document));
const accept = computed(() => {
  const exts = [];
  if (props.cap?.image) exts.push('.png', '.jpg', '.jpeg', '.webp', '.gif');
  if (props.cap?.video) exts.push('.mp4', '.3gp', '.mov');
  if (props.cap?.audio) exts.push('.mp3', '.ogg', '.oga', '.opus', '.m4a', '.aac', '.amr', '.wav', '.webm', '.weba');
  if (props.cap?.document) exts.push('.pdf', '.doc', '.docx', '.xls', '.xlsx', '.csv', '.txt', '.zip', '.rar', '.7z');
  return exts.join(',');
});

const KIND_BY_EXT = {
  '.png': 'image', '.jpg': 'image', '.jpeg': 'image', '.webp': 'image', '.gif': 'image',
  '.mp4': 'video', '.3gp': 'video', '.mov': 'video',
  '.mp3': 'audio', '.ogg': 'audio', '.oga': 'audio', '.opus': 'audio', '.m4a': 'audio',
  '.aac': 'audio', '.amr': 'audio', '.wav': 'audio', '.webm': 'audio', '.weba': 'audio',
};
const extOf = (n) => (String(n).match(/\.[a-z0-9]+$/i)?.[0] || '').toLowerCase();

/** 与 WhatsApp 渠道限制一致；文档受 JSON(base64) 32MB 请求体限制，实际上限约 23MB */
const LIMIT_MB = { image: 5, video: 16, audio: 16, document: 23, sticker: 1 };
const KIND_TEXT = { image: '图片', video: '视频', audio: '语音', document: '文件', sticker: '贴纸' };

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
function pickSticker() { stickerRef.value?.click?.(); }

/** 选文件后统一校验大小并生成待发送附件 */
function attachFile(f, forcedKind = '') {
  if (!f) return;
  const kind = forcedKind || KIND_BY_EXT[extOf(f.name)] || 'document';
  const limit = LIMIT_MB[kind] || 25;
  if (f.size > limit * 1024 * 1024) {
    toast(`${KIND_TEXT[kind] || '文件'}最大 ${limit}MB（当前 ${humanSize(f.size)}），请压缩或裁剪后再发`, 'error');
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    pending.value = {
      data: String(reader.result || ''), name: f.name, size: f.size, kind,
      // 音频默认识别为语音消息（发送时自动转 OGG/Opus），用户可取消勾选按普通音频文件发
      voice: kind === 'audio',
    };
  };
  reader.onerror = () => toast('读取文件失败', 'error');
  reader.readAsDataURL(f);
}

function onFile(e) {
  const f = e.target.files?.[0];
  e.target.value = '';          // 允许连续选同一个文件
  attachFile(f);
}

function onSticker(e) {
  const f = e.target.files?.[0];
  e.target.value = '';
  if (!f) return;
  if (!['.webp', '.png'].includes(extOf(f.name))) {
    toast('贴纸建议使用 .webp 图片（WhatsApp 要求）', 'error');
    return;
  }
  attachFile(f, 'sticker');
}

function clearPending() { pending.value = null; }

/* ---------------- 录音（MediaRecorder → 服务端转 OGG/Opus） ---------------- */
const recording = ref(false);
const recSec = ref(0);
const REC_MAX_SEC = 300;
let mediaRecorder = null;
let recStream = null;
let recChunks = [];
let recTimer = null;
let recStartedAt = 0;
let recMime = '';
let recExt = '.webm';

const canRecord = computed(() => !!props.cap?.audio
  && typeof navigator !== 'undefined'
  && !!navigator.mediaDevices?.getUserMedia
  && typeof window.MediaRecorder !== 'undefined');

function fmtRec(sec) {
  const s = Math.max(0, Number(sec) || 0);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/** 依次挑浏览器支持、且服务端认识的录音容器：Firefox→ogg/opus，Safari→m4a，Chrome→webm */
function pickRecMime() {
  const cands = [
    ['audio/ogg;codecs=opus', '.ogg'],
    ['audio/ogg', '.ogg'],
    ['audio/mp4', '.m4a'],
    ['audio/webm;codecs=opus', '.webm'],
    ['audio/webm', '.webm'],
  ];
  for (const [mime, ext] of cands) {
    try {
      if (window.MediaRecorder.isTypeSupported?.(mime)) return { mime, ext };
    } catch { /* ignore */ }
  }
  return { mime: '', ext: '.webm' };
}

function cleanupRecorder() {
  clearInterval(recTimer);
  recTimer = null;
  try { recStream?.getTracks?.().forEach((t) => t.stop()); } catch { /* ignore */ }
  recStream = null;
  mediaRecorder = null;
  recChunks = [];
  recording.value = false;
}

async function toggleRecord() {
  if (busy.value) return;
  if (recording.value) { stopRecording(); return; }
  if (pending.value) { toast('已有待发送附件，请先移除或发送后再录音', 'error'); return; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    const picked = pickRecMime();
    recMime = picked.mime;
    recExt = picked.ext;
    let mr;
    try {
      mr = recMime ? new window.MediaRecorder(stream, { mimeType: recMime }) : new window.MediaRecorder(stream);
    } catch {
      mr = new window.MediaRecorder(stream);
      recMime = mr.mimeType || '';
      recExt = /ogg/i.test(recMime) ? '.ogg' : /mp4|m4a/i.test(recMime) ? '.m4a' : '.webm';
    }
    recStream = stream;
    mediaRecorder = mr;
    recChunks = [];
    mr.ondataavailable = (e) => { if (e.data && e.data.size) recChunks.push(e.data); };
    mr.onstop = () => {
      clearInterval(recTimer);
      recTimer = null;
      const ms = Date.now() - recStartedAt;
      const chunks = recChunks;
      const mime = recMime || mr.mimeType || 'audio/webm';
      const ext = recExt;
      cleanupRecorder();
      recSec.value = 0;
      if (ms < 600) { toast('录音太短，已取消', 'error'); return; }
      const blob = new Blob(chunks, { type: mime });
      if (blob.size > 16 * 1024 * 1024) { toast('录音超过 16MB，请缩短时长', 'error'); return; }
      const ts = new Date().toTimeString().slice(0, 8).replace(/:/g, '');
      const name = `voice-${ts}${ext}`;
      const reader = new FileReader();
      reader.onload = () => {
        pending.value = {
          data: String(reader.result || ''), name, size: blob.size, kind: 'audio',
          voice: true, recorded: true,
        };
        toast('录音完成，可先试听再发送', 'ok');
      };
      reader.onerror = () => toast('读取录音失败', 'error');
      reader.readAsDataURL(blob);
    };
    mr.start(250);
    recStartedAt = Date.now();
    recSec.value = 0;
    recording.value = true;
    recTimer = setInterval(() => {
      recSec.value = Math.floor((Date.now() - recStartedAt) / 1000);
      if (recSec.value >= REC_MAX_SEC && recording.value) stopRecording();
    }, 500);
  } catch (err) {
    cleanupRecorder();
    toast('无法开始录音：' + (err?.message || '请允许浏览器使用麦克风'), 'error');
  }
}

function stopRecording() {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    try { mediaRecorder.stop(); } catch { cleanupRecorder(); }
  } else {
    cleanupRecorder();
  }
}

onBeforeUnmount(() => {
  try { if (mediaRecorder && mediaRecorder.state !== 'inactive') mediaRecorder.stop(); } catch { /* ignore */ }
  cleanupRecorder();
});

/* ---------------- 名片 ---------------- */
const showContact = ref(false);
const contact = ref({ name: '', phone: '', org: '' });
const contactBusy = ref(false);

function openContact() {
  contact.value = { name: '', phone: '', org: '' };
  showContact.value = true;
}

async function sendContact() {
  if (!props.submitContact) return;
  const c = contact.value;
  if (!c.name.trim() && !c.phone.trim()) { toast('至少填姓名或电话', 'error'); return; }
  contactBusy.value = true;
  try {
    const r = await props.submitContact([{ name: c.name.trim(), phone: c.phone.trim(), org: c.org.trim() }]);
    showContact.value = false;
    emit('done', r);
  } catch (e) { emit('error', e); } finally { contactBusy.value = false; }
}

/* ---------------- 交互菜单（按钮 / 列表） ---------------- */
const showInteractive = ref(false);
const interactiveBusy = ref(false);
const interactive = ref({ mode: 'buttons', body: '', footer: '', buttons: ['', ''], listButton: 'Menu', listTitle: 'Options', rows: [{ title: '', description: '' }] });
const ROW_MAX = 10;

function openInteractive() {
  interactive.value = {
    mode: 'buttons', body: '', footer: '', buttons: ['', ''],
    listButton: 'Menu', listTitle: 'Options', rows: [{ title: '', description: '' }],
  };
  showInteractive.value = true;
}
function addButton() { if (interactive.value.buttons.length < 3) interactive.value.buttons.push(''); }
function removeButton(i) { interactive.value.buttons.splice(i, 1); }
function addRow() { if (interactive.value.rows.length < ROW_MAX) interactive.value.rows.push({ title: '', description: '' }); }
function removeRow(i) { interactive.value.rows.splice(i, 1); }

async function sendInteractive() {
  if (!props.submitInteractive) return;
  const v = interactive.value;
  const body = v.body.trim();
  if (!body) { toast('请填写正文', 'error'); return; }
  let payload;
  if (v.mode === 'list') {
    const rows = v.rows.map((r) => ({ title: r.title.trim(), description: r.description.trim() })).filter((r) => r.title);
    if (!rows.length) { toast('请至少填一行列表项', 'error'); return; }
    payload = {
      body, footer: v.footer.trim(),
      list: { button: v.listButton.trim() || 'Menu', title: v.listTitle.trim() || 'Options', rows },
    };
  } else {
    const buttons = v.buttons.map((t) => t.trim()).filter(Boolean);
    if (!buttons.length) { toast('请至少填一个按钮', 'error'); return; }
    payload = { body, footer: v.footer.trim(), buttons };
  }
  interactiveBusy.value = true;
  try {
    const r = await props.submitInteractive(payload);
    showInteractive.value = false;
    emit('done', r);
  } catch (e) { emit('error', e); } finally { interactiveBusy.value = false; }
}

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
  if (recording.value) { toast('正在录音，请先点「停止」', 'error'); return; }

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
        voice: !!pending.value.voice && pending.value.kind === 'audio',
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
    <div v-if="recording" class="rec-bar">
      <span class="rec-dot"></span>
      <span class="rec-time">正在录音 {{ fmtRec(recSec) }}</span>
      <span class="tiny">最长 {{ Math.floor(REC_MAX_SEC / 60) }} 分钟，再点一次「停止」结束</span>
      <div style="flex:1"></div>
      <el-button size="small" type="danger" @click="stopRecording">⏹ 停止录音</el-button>
    </div>

    <div v-if="pending" class="attach-bar">
      <video v-if="pending.kind === 'video'" class="ab-preview" :src="pending.data" controls muted preload="metadata"></video>
      <img v-else-if="pending.kind === 'image' || pending.kind === 'sticker'" class="ab-preview" :src="pending.data" alt="" />
      <audio v-else-if="pending.kind === 'audio'" class="ab-audio" :src="pending.data" controls preload="metadata"></audio>
      <span v-else class="ab-ico">📄</span>
      <span class="ab-name">{{ pending.name }}</span>
      <span class="tiny">{{ humanSize(pending.size) }}</span>
      <template v-if="pending.kind === 'audio'">
        <el-checkbox v-if="cap.audioAsVoice" v-model="pending.voice" size="small" style="margin:0">
          作为语音消息发送
        </el-checkbox>
        <span v-if="pending.voice" class="tiny">（自动转 OGG/Opus）</span>
        <span v-else class="tiny">（按普通音频文件发）</span>
      </template>
      <span v-else-if="pending.kind === 'video'" class="tiny">（视频 ≤ 16MB，建议 MP4/H.264）</span>
      <span v-else class="tiny">（文本框内容会作为说明一起发出）</span>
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
        <el-tooltip content="图片 ≤5MB / 视频 ≤16MB / 语音 ≤16MB / 文件 ≤23MB" placement="top" :show-after="400">
          <el-button size="small" :disabled="busy" @click="pickFile">📎 附件</el-button>
        </el-tooltip>
        <el-tooltip v-if="cap.sticker" content="发送贴纸（webp，≤1MB）" placement="top" :show-after="400">
          <el-button size="small" :disabled="busy" @click="pickSticker">🏷 贴纸</el-button>
        </el-tooltip>
        <el-tooltip v-if="canRecord" :content="recording ? '点击停止录音' : '录一段语音，发送为语音消息（OGG/Opus）'" placement="top" :show-after="400">
          <el-button size="small" :type="recording ? 'danger' : 'default'" :disabled="busy || locating" @click="toggleRecord">
            {{ recording ? `⏹ ${fmtRec(recSec)}` : '🎙 录音' }}
          </el-button>
        </el-tooltip>
        <el-tooltip v-if="cap.location" content="发送我的位置" placement="top" :show-after="400">
          <el-button size="small" :disabled="busy || locating" @click="locate">{{ locating ? '定位中…' : '📍 位置' }}</el-button>
        </el-tooltip>
        <el-tooltip v-if="cap.contact" content="发送联系人名片" placement="top" :show-after="400">
          <el-button size="small" :disabled="busy" @click="openContact">👤 名片</el-button>
        </el-tooltip>
        <el-tooltip v-if="cap.interactive" content="发送按钮 / 列表菜单" placement="top" :show-after="400">
          <el-button size="small" :disabled="busy" @click="openInteractive">☰ 菜单</el-button>
        </el-tooltip>
        <input ref="fileRef" type="file" :accept="accept" hidden @change="onFile" />
        <input ref="stickerRef" type="file" accept=".webp,.png" hidden @change="onSticker" />
      </div>

      <span class="tiny hint">
        {{ channelConfigured ? 'Enter 发送 · ⌘/Ctrl + Enter 换行' : '渠道未配置：消息会保存为草稿，不会真的发出' }}
      </span>
      <div style="flex:1"></div>
      <el-button type="primary" :disabled="busy || recording || (!text.trim() && !pending)" @click="send">
        {{ busy ? '处理中…' : (channelConfigured ? '发送' : '存为草稿') }}
      </el-button>
    </div>

    <!-- 名片 -->
    <el-dialog v-model="showContact" title="发送名片" width="420px" append-to-body align-center>
      <div class="fld"><label>姓名</label><el-input v-model="contact.name" placeholder="Michael Braun" /></div>
      <div class="fld"><label>电话</label><el-input v-model="contact.phone" placeholder="+49 151 12345678" /></div>
      <div class="fld"><label>公司（可选）</label><el-input v-model="contact.org" placeholder="Braun Industrie GmbH" /></div>
      <template #footer>
        <el-button size="small" @click="showContact = false">取消</el-button>
        <el-button type="primary" size="small" :loading="contactBusy" @click="sendContact">发送</el-button>
      </template>
    </el-dialog>

    <!-- 交互菜单：按钮 / 列表 -->
    <el-dialog v-model="showInteractive" title="发送交互菜单" width="480px" append-to-body align-center>
      <div class="fld">
        <label>类型</label>
        <el-radio-group v-model="interactive.mode" size="small">
          <el-radio-button value="buttons">快速回复按钮（1–3 个）</el-radio-button>
          <el-radio-button value="list">列表菜单（最多 10 行）</el-radio-button>
        </el-radio-group>
      </div>
      <div class="fld"><label>正文（≤ 1024 字符）</label><el-input v-model="interactive.body" type="textarea" :rows="2" placeholder="May I know your target quantity?" /></div>
      <div class="fld"><label>页脚（可选）</label><el-input v-model="interactive.footer" placeholder="Reply by selecting below" /></div>

      <template v-if="interactive.mode === 'buttons'">
        <div class="fld">
          <label>按钮文案（每条 ≤ 20 字符，按钮内容按目标语言填写）</label>
          <div v-for="(b, i) in interactive.buttons" :key="i" class="it-row">
            <el-input v-model="interactive.buttons[i]" :placeholder="`按钮 ${i + 1}`" maxlength="20" show-word-limit />
            <el-button link size="small" :disabled="interactive.buttons.length <= 1" @click="removeButton(i)">删除</el-button>
          </div>
          <el-button link size="small" :disabled="interactive.buttons.length >= 3" @click="addButton">＋ 添加按钮</el-button>
        </div>
      </template>

      <template v-else>
        <div class="fld-2">
          <div class="fld"><label>菜单按钮文字（≤ 20 字符）</label><el-input v-model="interactive.listButton" maxlength="20" /></div>
          <div class="fld"><label>分组标题（≤ 24 字符）</label><el-input v-model="interactive.listTitle" maxlength="24" /></div>
        </div>
        <div class="fld">
          <label>列表项（标题 ≤ 24 字符，说明 ≤ 72 字符）</label>
          <div v-for="(r, i) in interactive.rows" :key="i" class="it-row">
            <el-input v-model="interactive.rows[i].title" placeholder="选项标题" maxlength="24" />
            <el-input v-model="interactive.rows[i].description" placeholder="说明（可选）" maxlength="72" style="max-width:180px" />
            <el-button link size="small" :disabled="interactive.rows.length <= 1" @click="removeRow(i)">删除</el-button>
          </div>
          <el-button link size="small" :disabled="interactive.rows.length >= 10" @click="addRow">＋ 添加列表项</el-button>
        </div>
      </template>

      <template #footer>
        <el-button size="small" @click="showInteractive = false">取消</el-button>
        <el-button type="primary" size="small" :loading="interactiveBusy" @click="sendInteractive">发送</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.attach-bar{ display:flex; align-items:center; gap:8px; font-size:12px; background:#f4f6f9;
  border:1px solid #e6eaef; border-radius:8px; padding:6px 10px; margin-bottom:8px }
.ab-ico{ font-size:15px }
.ab-preview{ max-width:96px; max-height:64px; border-radius:6px; object-fit:cover; background:#000 }
.ab-audio{ max-width:220px; height:32px }
.ab-name{ font-weight:600; max-width:280px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
.rec-bar{ display:flex; align-items:center; gap:8px; font-size:12px; background:#fff4f4;
  border:1px solid #f3c6c6; border-radius:8px; padding:6px 10px; margin-bottom:8px; color:#b42318 }
.rec-dot{ width:8px; height:8px; border-radius:50%; background:#e53935; animation: recPulse 1s ease-in-out infinite }
.rec-time{ font-weight:600 }
@keyframes recPulse{ 0%,100%{ opacity:1; transform:scale(1) } 50%{ opacity:.35; transform:scale(.85) } }
.fld{ margin-bottom:10px }
.fld label{ display:block; font-size:12px; color:var(--mut); margin-bottom:4px }
.fld-2{ display:grid; grid-template-columns:1fr 1fr; gap:10px }
.it-row{ display:flex; align-items:center; gap:6px; margin-bottom:6px }
.tools{ display:flex; flex-wrap:wrap; gap:6px; flex:1 1 auto; min-width:0 }
/* 窄屏时工具栏整体换到下一行，避免把「发送」挤出容器 */
.composer .row{ flex-wrap:wrap; row-gap:8px }
.composer .hint{ flex:0 1 auto; min-width:0 }
@media (max-width:1180px){
  .composer .lang-pick{ width:100% }
  /* 中等宽度先收起提示文字（信息量最低），给工具按钮让位 */
  .composer .hint{ display:none }
}
</style>

