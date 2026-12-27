<script setup>
/**
 * 消息流：按 kind 渲染不同气泡（文本 / 图片 / 视频 / 语音 / 文件 / 贴纸 / 位置 / 名片 / 系统提示），
 * 下面再挂译文块与补译入口。
 *
 * 自动滚动到底部由组件自己负责，新增消息时父组件不需要再传 ref。
 *
 * 设计取舍：图片用 el-image 带预览，语音用原生 audio 做底层播放、外面套自定义气泡
 * （拖动/键盘定位、倍速、转文字），视频用 <video controls>；这些都不能 el- 化。
 */
import { computed, nextTick, ref, watch } from 'vue';
import { fmtTime } from '../../utils/date.js';
import { langLabel } from '../../utils/format.js';
import { mediaUrl, transcribeMessage } from '../../api/inbox.js';
import { toast } from '../../utils/dialog.js';

const props = defineProps({
  messages: { type: Array, default: () => [] },
  missingCount: { type: Number, default: 0 },
  fixing: { type: Boolean, default: false },
  /** 当前渠道是否支持给消息打表情（仅 WhatsApp） */
  canReact: { type: Boolean, default: false },
});
const emit = defineEmits(['translate', 'fix', 'react', 'download']);

const bodyEl = ref(null);
const lightbox = ref(null);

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

const KIND_LABEL = {
  image: '图片', video: '视频', audio: '语音', document: '文件',
  sticker: '贴纸', location: '位置', contact: '名片', contacts: '名片集',
  order: '商品订单', unsupported: '不支持的类型', system: '系统提示',
};

/** 有媒体文件本体（能预览）的判定 */
const hasMedia = (m) => !!m.mediaId;
/** 媒体没下载下来但还留着来源（Meta media id / 公网 url），可以手动重试下载 */
const canRedownload = (m) => !hasMedia(m) && !!(m.mediaMetaId || m.mediaUrl)
  && ['image', 'video', 'audio', 'document', 'sticker'].includes(m.kind);

function srcOf(m) { return mediaUrl(m.mediaId); }

function humanSize(n) {
  const v = Number(n) || 0;
  if (!v) return '';
  if (v < 1024) return `${v} B`;
  if (v < 1024 ** 2) return `${(v / 1024).toFixed(0)} KB`;
  return `${(v / 1024 ** 2).toFixed(1)} MB`;
}

/** 系统提示（已送达 / 已读 / 撤回）单独一行居中，不占气泡 */
const isSystem = (m) => m.kind === 'system';

function openImage(m) { lightbox.value = srcOf(m); }

function mapLink(loc) {
  return `https://www.openstreetmap.org/?mlat=${loc.lat}&mlon=${loc.lng}#map=16/${loc.lat}/${loc.lng}`;
}

/* ---------------- 语音气泡：可拖动的 App 风格播放器 ---------------- */

/** 每条语音的独立播放状态（按消息 id 存，互不干扰） */
const audioState = ref({});
/** DOM 节点不用进响应式，只做事件目标 */
const audioEls = {};
/** 转写进度：哪些消息正在转文字 */
const transcribing = ref({});
/** 拖动进度 / 悬停预览 */
const seeking = ref({});
const hoverInfo = ref({});

function setAudioEl(id, el) {
  if (el) audioEls[id] = el;
  else delete audioEls[id];
}

/** 拿到/刷新这条语音的状态对象 */
function audioOf(m) {
  if (!audioState.value[m.id]) {
    audioState.value[m.id] = {
      playing: false,
      cur: 0,
      dur: m.rec?.seconds || m.transcript?.seconds || 0,
      loading: true,
      error: false,
      rate: 1,
    };
  }
  return audioState.value[m.id];
}

/** 波形仅表达进度，不假装是真实频谱 */
const BARS = 30;

/** 每根条的高度：按消息 id + 索引确定性生成，同一条语音每次渲染一致 */
function barHeight(m, i) {
  let h = 0;
  const s = m.id + ':' + i;
  for (let k = 0; k < s.length; k++) h = (h * 31 + s.charCodeAt(k)) >>> 0;
  const v = 0.24 + (h % 100) / 100 * 0.76;
  return Math.round(6 + v * 22);
}

/** 当前这根条是否已经播过 */
function barLit(m, i) {
  const a = audioOf(m);
  if (!a.dur) return false;
  return (i + 0.5) / BARS <= a.cur / a.dur;
}

function fmtSec(n) {
  const s = Math.max(0, Math.round(n || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function pctOf(m) {
  const a = audioOf(m);
  return a.dur ? Math.min(100, Math.max(0, (a.cur / a.dur) * 100)) : 0;
}

/** 同一时刻只允许一条语音在放 */
function pauseOthers(id) {
  Object.keys(audioEls).forEach((otherId) => {
    if (otherId === id) return;
    const el = audioEls[otherId];
    if (el && !el.paused) el.pause();
    const s = audioState.value[otherId];
    if (s) s.playing = false;
  });
}

function toggleAudio(m) {
  const a = audioOf(m);
  const el = audioEls[m.id];
  if (!el) return;
  if (a.playing) { el.pause(); return; }
  if (a.error) { a.error = false; el.load(); }
  pauseOthers(m.id);
  el.playbackRate = a.rate;
  el.play().then(() => { a.loading = false; a.error = false; }).catch(() => {
    a.loading = false;
    a.error = true;
    toast('语音播放失败，点播放键重试', 'error');
  });
}

function onAudioEvent(m, e) {
  const a = audioOf(m);
  const el = e.target;
  if (e.type === 'loadedmetadata' || e.type === 'durationchange') {
    if (Number.isFinite(el.duration) && el.duration > 0) a.dur = el.duration;
    a.loading = false;
  }
  if (e.type === 'timeupdate') a.cur = el.currentTime;
  if (e.type === 'play') { a.playing = true; a.loading = false; }
  if (e.type === 'waiting' || e.type === 'loadstart') a.loading = true;
  if (e.type === 'playing' || e.type === 'canplay') a.loading = false;
  if (e.type === 'pause') a.playing = false;
  if (e.type === 'ended') { a.playing = false; a.cur = 0; }
  if (e.type === 'error') { a.loading = false; a.error = true; }
}

function seekAt(m, e) {
  const el = audioEls[m.id];
  const a = audioOf(m);
  if (!el || !a.dur) return;
  const rect = e.currentTarget.getBoundingClientRect();
  if (!rect.width) return;
  const p = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
  a.cur = p * a.dur;
  el.currentTime = a.cur;
}

function onSeekDown(m, e) {
  seeking.value[m.id] = true;
  try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* 某些浏览器/触屏不支持 */ }
  seekAt(m, e);
}

function onSeekMove(m, e) {
  const a = audioOf(m);
  if (!a.dur) return;
  const rect = e.currentTarget.getBoundingClientRect();
  const p = rect.width ? Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)) : 0;
  hoverInfo.value[m.id] = { pct: p * 100, t: p * a.dur };
  if (seeking.value[m.id]) seekAt(m, e);
}

function onSeekUp(m, e) {
  if (!seeking.value[m.id]) return;
  seeking.value[m.id] = false;
  try { e.currentTarget.releasePointerCapture?.(e.pointerId); } catch { /* 捕获可能已自动释放 */ }
  seekAt(m, e);
}

function onSeekLeave(m) {
  if (!seeking.value[m.id]) hoverInfo.value[m.id] = null;
}

function onSeekKey(m, e) {
  const el = audioEls[m.id];
  const a = audioOf(m);
  if (!el || !a.dur) return;
  const step = e.shiftKey ? 10 : 5;
  let t = a.cur;
  if (e.key === 'ArrowLeft') t -= step;
  else if (e.key === 'ArrowRight') t += step;
  else if (e.key === 'Home') t = 0;
  else if (e.key === 'End') t = a.dur;
  else return;
  e.preventDefault();
  a.cur = Math.min(a.dur, Math.max(0, t));
  el.currentTime = a.cur;
}

function cycleRate(m) {
  const a = audioOf(m);
  const rates = [1, 1.5, 2];
  a.rate = rates[(rates.indexOf(a.rate) + 1) % rates.length];
  const el = audioEls[m.id];
  if (el) el.playbackRate = a.rate;
}

async function doTranscribe(m) {
  if (transcribing.value[m.id]) return;
  transcribing.value[m.id] = true;
  try {
    const r = await transcribeMessage(m.id);
    m.transcript = r.message.transcript;
    toast(r.cached ? '已转过，直接看' : '已转成文字', 'ok');
  } catch (e) { toast(e.message, 'error'); } finally {
    transcribing.value[m.id] = false;
  }
}

/** 折叠的转写文字：点开看全部 */
const openTranscript = ref({});
function toggleTranscript(m) { openTranscript.value[m.id] = !openTranscript.value[m.id]; }

function scrollBottom() {
  nextTick(() => { if (bodyEl.value) bodyEl.value.scrollTop = bodyEl.value.scrollHeight; });
}

watch(() => props.messages.length, scrollBottom, { immediate: true });
defineExpose({ scrollBottom });

const reactFor = computed(() => (m) => (props.canReact && m.dir === 'in' && m.channelMsgId ? m : null));
</script>

<template>
  <div ref="bodyEl" class="thread-body">
    <div v-if="missingCount" class="fixbar">
      有 {{ missingCount }} 条消息还没有中文译文
      <button class="tbtn" :disabled="fixing" @click="emit('fix')">{{ fixing ? '补译中…' : '一键补译' }}</button>
    </div>

    <template v-for="m in messages" :key="m.id">
      <!-- 系统提示：居中灰字 -->
      <div v-if="isSystem(m)" class="sys-line">{{ m.text || '系统消息' }}</div>

      <div v-else class="msg" :class="[m.dir, `k-${m.kind || 'text'}`]">
        <div
          class="bubble"
          :class="{ draft: m.status === 'draft', tpl: m.kind === 'template', media: hasMedia(m) || m.kind === 'location' }"
        >
          <span v-if="m.kind === 'template'" class="ttag">模板消息</span>

          <!-- 图片 / 贴纸 -->
          <template v-if="m.kind === 'image' || m.kind === 'sticker'">
            <div v-if="hasMedia(m)" class="media-img" :class="{ sticker: m.kind === 'sticker' }">
              <el-image
                :src="srcOf(m)" fit="cover" :preview-src-list="[srcOf(m)]"
                :preview-teleported="true" hide-on-click-modal
              >
                <template #error>
                  <div class="media-miss">图片加载失败</div>
                </template>
              </el-image>
            </div>
            <div v-else class="media-miss">［{{ KIND_LABEL[m.kind] }}］暂时取不到文件</div>
            <div v-if="m.caption" class="cap">{{ m.caption }}</div>
          </template>

          <!-- 视频 -->
          <template v-else-if="m.kind === 'video'">
            <video v-if="hasMedia(m)" class="media-video" :src="srcOf(m)" controls playsinline preload="metadata"></video>
            <div v-else class="media-miss">［视频］暂时取不到文件{{ canRedownload(m) ? '，可点下方重新下载' : '' }}</div>
            <div v-if="m.caption" class="cap">{{ m.caption }}</div>
          </template>

          <!-- 语音：可拖动进度的 App 风格气泡 -->
          <template v-else-if="m.kind === 'audio'">
            <div v-if="hasMedia(m)" class="voice-wrap">
              <div class="voice-card" :class="{ playing: audioOf(m).playing, error: audioOf(m).error }">
                <button class="vc-play" :title="audioOf(m).error ? '重试播放' : audioOf(m).playing ? '暂停' : '播放'" @click="toggleAudio(m)">
                  <span v-if="audioOf(m).loading" class="vc-loading"></span>
                  <span v-else-if="audioOf(m).playing" class="vc-pause"><i></i><i></i></span>
                  <span v-else class="vc-tri"></span>
                </button>
                <div
                  class="vc-mid" role="slider" tabindex="0"
                  :aria-valuemin="0" :aria-valuemax="Math.round(audioOf(m).dur || 0)"
                  :aria-valuenow="Math.round(audioOf(m).cur)"
                  :aria-label="`语音进度 ${fmtSec(audioOf(m).cur)} / ${fmtSec(audioOf(m).dur)}`"
                  @pointerdown="onSeekDown(m, $event)" @pointermove="onSeekMove(m, $event)"
                  @pointerup="onSeekUp(m, $event)" @pointercancel="onSeekUp(m, $event)"
                  @pointerleave="onSeekLeave(m)" @keydown="onSeekKey(m, $event)"
                >
                  <div class="vc-bars">
                    <span
                      v-for="i in BARS" :key="i" class="vc-bar"
                      :class="{ lit: barLit(m, i - 1) }"
                      :style="{ height: barHeight(m, i - 1) + 'px' }"
                    ></span>
                    <span class="vc-thumb" :style="{ left: pctOf(m) + '%' }"></span>
                  </div>
                  <div class="vc-time">
                    <span>{{ fmtSec(audioOf(m).cur) }}</span>
                    <span>{{ fmtSec(audioOf(m).dur) }}</span>
                  </div>
                  <span v-if="hoverInfo[m.id]" class="vc-hover" :style="{ left: hoverInfo[m.id].pct + '%' }">{{ fmtSec(hoverInfo[m.id].t) }}</span>
                </div>
                <button class="vc-rate" title="切换播放速度" @click="cycleRate(m)">{{ audioOf(m).rate }}×</button>
              </div>
              <audio
                :ref="(el) => setAudioEl(m.id, el)" class="vc-audio" :src="srcOf(m)" preload="metadata"
                @loadedmetadata="onAudioEvent(m, $event)" @durationchange="onAudioEvent(m, $event)"
                @timeupdate="onAudioEvent(m, $event)" @play="onAudioEvent(m, $event)"
                @playing="onAudioEvent(m, $event)" @waiting="onAudioEvent(m, $event)"
                @canplay="onAudioEvent(m, $event)" @loadstart="onAudioEvent(m, $event)"
                @pause="onAudioEvent(m, $event)" @ended="onAudioEvent(m, $event)"
                @error="onAudioEvent(m, $event)"
              ></audio>

              <div v-if="audioOf(m).error" class="vc-error">播放失败，点播放键重试</div>

              <div v-if="m.transcript?.text" class="vc-text" :class="{ open: openTranscript[m.id] }" @click="toggleTranscript(m)" :title="openTranscript[m.id] ? '点击收起' : '点击展开全文'">
                <span class="tag">转文字</span>
                <span class="vc-text-body" :class="{ clamp: !openTranscript[m.id] }">{{ m.transcript.text }}</span>
                <span class="vc-text-hint">{{ openTranscript[m.id] ? '收起' : '展开' }}</span>
              </div>
              <button
                v-else class="vc-tr" :class="{ busy: transcribing[m.id] }"
                :disabled="transcribing[m.id]" @click="doTranscribe(m)"
              >{{ transcribing[m.id] ? '转写中…' : '转成文字' }}</button>
            </div>
            <div v-else class="media-miss">［语音消息］暂时取不到文件</div>
          </template>

          <!-- 文件 -->
          <template v-else-if="m.kind === 'document'">
            <a v-if="hasMedia(m)" class="file-card" :href="srcOf(m)" target="_blank" rel="noopener">
              <span class="fc-ico">📄</span>
              <span class="fc-main">
                <span class="fc-name">{{ m.mediaName || '文件' }}</span>
                <span class="fc-size">{{ humanSize(m.mediaSize) }}</span>
              </span>
              <span class="fc-dl">下载</span>
            </a>
            <div v-else class="media-miss">［文件］{{ m.mediaName || '' }} 暂时取不到</div>
            <div v-if="m.caption" class="cap">{{ m.caption }}</div>
          </template>

          <!-- 位置 -->
          <template v-else-if="m.kind === 'location' && m.location">
            <a class="loc-card" :href="mapLink(m.location)" target="_blank" rel="noopener">
              <span class="loc-ico">📍</span>
              <span class="fc-main">
                <span class="fc-name">{{ m.location.name || (m.location.isLive ? '实时位置' : '共享位置') }}<span v-if="m.location.isLive" class="ktag" style="margin-left:6px">实时</span></span>
                <span class="fc-size">{{ m.location.address || '' }}</span>
                <span class="fc-size mono">{{ m.location.lat }}, {{ m.location.lng }}</span>
              </span>
            </a>
          </template>

          <!-- 名片 -->
          <template v-else-if="(m.kind === 'contact' || m.kind === 'contacts') && m.contacts?.length">
            <div class="card-list">
              <div v-for="(c, i) in m.contacts" :key="i" class="contact-card">
                <span class="loc-ico">👤</span>
                <span class="fc-main">
                  <span class="fc-name">{{ c.name || '联系人' }}</span>
                  <span class="fc-size mono">{{ c.phone }}</span>
                  <span v-if="c.org" class="fc-size">{{ c.org }}</span>
                </span>
              </div>
            </div>
          </template>

          <!-- 我方发出的交互菜单（按钮 / 列表） -->
          <template v-else-if="m.kind === 'interactive' && (m.buttons?.length || m.list)">
            <div class="body-text">{{ m.text }}</div>
            <div v-if="m.buttons?.length" class="it-btns">
              <span v-for="(b, i) in m.buttons" :key="i" class="it-btn">{{ b }}</span>
            </div>
            <div v-else-if="m.list" class="it-list">
              <div v-for="(r, i) in (m.list.rows || [])" :key="i" class="it-row">
                <b>{{ r.title }}</b><span v-if="r.description" class="tiny"> — {{ r.description }}</span>
              </div>
              <div v-if="m.list.button" class="tiny" style="margin-top:4px">菜单按钮：{{ m.list.button }}</div>
            </div>
            <div v-if="m.footer" class="tiny" style="margin-top:4px">{{ m.footer }}</div>
          </template>

          <!-- 文本 / 按钮回复 / 交互回复 / 表情 / 订单 / 未支持类型 -->
          <template v-else>
            <span v-if="m.kind === 'button' || m.kind === 'interactive'" class="ktag">{{ m.kind === 'button' ? '按钮回复' : '菜单选择' }}</span>
            <span v-else-if="m.kind === 'reaction'" class="ktag">表情回应</span>
            <span v-else-if="m.kind === 'order'" class="ktag">商品订单</span>
            <span v-else-if="m.kind === 'unsupported'" class="ktag">不支持</span>
            <div class="body-text">{{ m.text }}</div>
          </template>

          <div v-if="m.translation" class="trans" :class="{ mock: m.translation.mocked }">
            <span class="tag">{{ transLabel(m) }}</span>
            {{ m.translation.text }}
          </div>
        </div>

        <div class="msg-meta">
          <span>{{ fmtTime(m.ts) }}</span>
          <span v-if="m.status === 'sending'">发送中…</span>
          <span v-else-if="m.status === 'delivered'" class="st-ok">已送达</span>
          <span v-else-if="m.status === 'read'" class="st-ok">已读</span>
          <span v-else-if="m.status === 'failed' || m.status === 'draft'" style="color:#8a5a00">
            {{ m.status === 'draft' ? '未发送' : '发送失败' }}
          </span>
          <span v-if="m.myReaction" class="my-react">{{ m.myReaction }}</span>
          <span v-if="m.status === 'draft' && m.error" class="tiny" style="max-width:320px">{{ m.error }}</span>
          <button v-if="m.translation?.mocked || m.translationError" class="tbtn" @click="emit('translate', m)">
            重新翻译
          </button>
          <button v-if="canRedownload(m)" class="tbtn" @click="emit('download', m)">重新下载媒体</button>
          <button v-if="reactFor(m)" class="tbtn react-btn" title="回一个表情" @click="emit('react', m)">😊</button>
        </div>
      </div>
    </template>

    <div v-if="!messages.length" class="empty"><b>还没有消息</b>等对方发来，或点左上「模拟入站」</div>
  </div>
</template>

<style scoped>
.sys-line{ text-align:center; font-size:12px; color:var(--mut); padding:6px 0 }
.ktag{ display:inline-block; font-size:11px; line-height:16px; padding:0 6px; border-radius:4px;
  background:#eef3f9; color:#476a8d; margin-right:6px }
.body-text{ white-space:pre-wrap; word-break:break-word; overflow-wrap:anywhere }

.media-img{ max-width:min(280px,100%); border-radius:8px; overflow:hidden; background:var(--el-fill-color-light) }
.media-img .el-image{ width:100%; height:auto; display:block }
.media-img :deep(img){ max-height:320px; object-fit:cover }
.media-img.sticker{ max-width:150px; background:transparent }
.media-miss{ font-size:12.5px; color:var(--mut); padding:4px 0; overflow-wrap:anywhere }
.media-video{ max-width:min(320px,100%); width:100%; border-radius:8px; display:block }
.it-btns{ display:flex; flex-wrap:wrap; gap:6px; margin-top:6px }
.it-btn{ font-size:12px; padding:3px 10px; border-radius:8px; border:1px solid var(--el-color-primary,#2f6db5);
  color:var(--el-color-primary,#2f6db5); background:#fff; white-space:nowrap }
.it-list{ margin-top:6px; border-top:1px dashed var(--bd); padding-top:6px; display:flex; flex-direction:column; gap:4px }
.it-row{ font-size:12.5px; overflow-wrap:anywhere }

/* ---- 语音播放器：进度可拖 / 可键盘定位 / 悬停看时间 ---- */
/* 宽度跟随气泡并限制在 320px 内，窄屏时整体收缩，避免把转写文字撑出气泡 */
.voice-wrap{ display:flex; flex-direction:column; gap:6px; width:100%; max-width:320px; min-width:0; box-sizing:border-box }
.voice-card{
  display:flex; align-items:center; gap:10px;
  width:100%; min-width:0; max-width:320px; box-sizing:border-box; padding:9px 12px;
  background:#fff; border:1px solid #e4e8ee; border-radius:16px; border-bottom-right-radius:6px;
  box-shadow:0 1px 3px rgba(18,28,45,.06); transition:box-shadow .15s;
}
.voice-card:hover{ box-shadow:0 3px 10px rgba(18,28,45,.11) }
.msg.out .voice-card{ background:#e9f7ef; border-color:#cfe8d8; border-bottom-right-radius:16px; border-bottom-left-radius:6px }
.voice-card.error{ border-color:#e7c3bf }
.vc-audio{ display:none }
.vc-play{
  flex:0 0 38px; width:38px; height:38px; border-radius:50%; border:0; cursor:pointer;
  background:var(--el-color-primary,#2f6db5); color:#fff; display:flex; align-items:center; justify-content:center;
  box-shadow:0 2px 6px rgba(47,109,181,.35); transition:transform .12s,box-shadow .12s;
}
.vc-play:hover{ transform:scale(1.05) }
.vc-play:active{ transform:scale(.94) }
.msg.out .vc-play{ background:#22a15c; box-shadow:0 2px 6px rgba(34,161,92,.35) }
.vc-tri{ display:block; width:0; height:0; border-left:11px solid #fff; border-top:7px solid transparent; border-bottom:7px solid transparent; margin-left:2px }
.vc-pause{ display:flex; gap:4px }
.vc-pause i{ width:3px; height:14px; background:#fff; border-radius:2px }
.vc-loading{ width:14px; height:14px; border:2px solid rgba(255,255,255,.45); border-top-color:#fff; border-radius:50%; animation:vc-spin .7s linear infinite }
@keyframes vc-spin{ to{ transform:rotate(360deg) } }
.vc-mid{ flex:1; min-width:0; position:relative; cursor:pointer; touch-action:none; outline:none }
.vc-mid:focus-visible{ box-shadow:0 0 0 2px rgba(47,109,181,.35); border-radius:6px }
.vc-bars{ position:relative; display:flex; align-items:center; gap:2px; height:28px; min-width:0; overflow:hidden }
.vc-bar{ width:3px; border-radius:2px; background:#cdd6e0; flex:0 1 3px; min-width:2px; transition:background .15s }
.msg.out .vc-bar{ background:#bcdcc9 }
.vc-bar.lit{ background:#5b7fa6 }
.msg.out .vc-bar.lit{ background:#1f8f4f }
.vc-thumb{
  position:absolute; top:50%; width:8px; height:8px; border-radius:50%;
  background:var(--el-color-primary,#2f6db5); box-shadow:0 0 0 2px #fff;
  transform:translate(-50%,-50%); pointer-events:none; transition:left .08s linear;
}
.msg.out .vc-thumb{ background:#1f8f4f }
.vc-time{ display:flex; justify-content:space-between; font-size:10.5px; color:var(--mut); margin-top:1px; font-variant-numeric:tabular-nums }
.vc-hover{
  position:absolute; top:-20px; transform:translateX(-50%);
  background:#14202c; color:#fff; font-size:10px; line-height:16px; padding:0 5px; border-radius:4px;
  pointer-events:none; white-space:nowrap; font-variant-numeric:tabular-nums;
}
.vc-rate{
  flex:0 0 auto; border:0; background:transparent; color:var(--mut);
  font-size:11px; cursor:pointer; padding:3px 4px; border-radius:5px;
}
.vc-rate:hover{ background:rgba(20,32,44,.06); color:var(--ink) }
.msg.out .vc-rate{ color:#3d6b53 }
.vc-error{ font-size:11.5px; color:var(--dan) }
.vc-text{
  display:flex; align-items:flex-start; gap:6px; font-size:12.5px; line-height:1.5;
  width:100%; max-width:100%; min-width:0; box-sizing:border-box;
  background:#f4f8fb; border:1px solid #e3ecf4; border-radius:10px; padding:7px 9px; cursor:pointer;
  transition:background .15s;
}
.vc-text:hover,.vc-text.open{ background:#eef4fa }
.vc-text .tag{ flex:0 0 auto; font-size:10.5px; padding:0 5px; border-radius:4px; background:#e0ecf7; color:#3a6a99; margin-top:1px }
.vc-text-body{ flex:1; min-width:0; word-break:break-word; overflow-wrap:anywhere }
.vc-text-body.clamp{ display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden }
.vc-text-hint{ flex:0 0 auto; font-size:11px; color:var(--mut); margin-top:1px }
.vc-tr{ align-self:flex-start; border:0; background:none; color:#2f6db5; cursor:pointer; font-size:12px; padding:0 2px }
.vc-tr.busy::before{
  content:''; display:inline-block; width:9px; height:9px; margin-right:5px; vertical-align:-1px;
  border:1.5px solid rgba(47,109,181,.35); border-top-color:#2f6db5; border-radius:50%; animation:vc-spin .7s linear infinite;
}
.vc-tr:disabled{ opacity:.65; cursor:default }
.cap{ margin-top:6px }

.file-card,.loc-card{ display:flex; align-items:center; gap:10px; width:100%; min-width:0; max-width:min(300px,100%);
  text-decoration:none; color:inherit; padding:4px 0 }
.file-card:hover,.loc-card:hover{ opacity:.82 }
.fc-ico,.loc-ico{ font-size:20px; line-height:1 }
.fc-main{ display:flex; flex-direction:column; min-width:0; flex:1 }
.fc-name{ font-size:13px; font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
.fc-size{ font-size:11.5px; color:var(--mut); overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
.fc-dl{ font-size:12px; color:var(--el-color-primary) }
.mono{ font-family:ui-monospace,SFMono-Regular,Menlo,monospace }
.card-list{ display:flex; flex-direction:column; gap:8px }
.contact-card{ display:flex; align-items:center; gap:10px }

.st-ok{ color:var(--el-color-success) }
.my-react{ font-size:13px }
.react-btn{ opacity:0; transition:opacity .15s }
.msg:hover .react-btn{ opacity:1 }
</style>
