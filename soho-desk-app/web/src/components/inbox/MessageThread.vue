<script setup>
/**
 * 消息流：按 kind 渲染不同气泡（文本 / 图片 / 视频 / 语音 / 文件 / 贴纸 / 位置 / 名片 / 系统提示），
 * 下面再挂译文块与补译入口。
 *
 * 自动滚动到底部由组件自己负责，新增消息时父组件不需要再传 ref。
 *
 * 设计取舍：图片用 el-image 带预览，语音用原生 audio（浏览器自带的够用、还能拖动进度），
 * 视频用 <video controls>；这些都不能 el- 化，否则交互反而更差。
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
const emit = defineEmits(['translate', 'fix', 'react']);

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

/* ---------------- 语音气泡：App 风格 ---------------- */

/** 每条语音的独立播放状态（按消息 id 存，互不干扰） */
const audioState = ref({});
/** 转写进度：哪些消息正在转文字 */
const transcribing = ref({});

/** 拿到/刷新这条语音的的状态对象 */
function audioOf(m) {
  if (!audioState.value[m.id]) {
    audioState.value[m.id] = { playing: false, cur: 0, dur: m.rec?.seconds || m.transcript?.seconds || 0 };
  }
  return audioState.value[m.id];
}

/** 波形条数固定，视觉上靠「播放进度高的条变亮」表达进度；当前没有频谱就不造假波形 */
const BARS = 34;

/** 每根条的高度：用确定性伪随机（按消息 id + 索引），保证同一条语音每次渲染一致、不会闪 */
function barHeight(m, i) {
  let h = 0;
  const s = m.id + ':' + i;
  for (let k = 0; k < s.length; k++) h = (h * 31 + s.charCodeAt(k)) >>> 0;
  const v = 0.24 + (h % 100) / 100 * 0.76;   // 0.24 ~ 1.0
  return Math.round(6 + v * 22);              // 6 ~ 28px
}

/** 当前这根条是否「已经播过」（按进度点亮） */
function barLit(m, i) {
  const a = audioOf(m);
  if (!a.dur) return false;
  return (i / BARS) <= (a.cur / a.dur);
}

function fmtSec(n) {
  const s = Math.max(0, Math.round(n || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function toggleAudio(m) {
  const a = audioOf(m);
  const el = document.querySelector(`audio[data-mid="${m.id}"]`);
  if (!el) return;
  if (a.playing) { el.pause(); return; }
  // 停掉别的语音：同一时刻只允许一条在放
  Object.keys(audioState.value).forEach((id) => {
    if (id !== m.id && audioState.value[id].playing) {
      const o = document.querySelector(`audio[data-mid="${id}"]`);
      o?.pause();
      audioState.value[id].playing = false;
    }
  });
  el.play().catch(() => {});
}

function onAudioEvent(m, e) {
  const a = audioOf(m);
  const el = e.target;
  if (e.type === 'loadedmetadata' || e.type === 'durationchange') {
    if (Number.isFinite(el.duration) && el.duration > 1) a.dur = el.duration;
  }
  if (e.type === 'timeupdate') a.cur = el.currentTime;
  if (e.type === 'play') a.playing = true;
  if (e.type === 'pause' || e.type === 'ended') { a.playing = false; if (e.type === 'ended') a.cur = 0; }
}

/** 进度点击：按点击位置跳转 */
function seekAudio(m, e) {
  const el = document.querySelector(`audio[data-mid="${m.id}"]`);
  const a = audioOf(m);
  if (!el || !a.dur) return;
  const rect = e.currentTarget.getBoundingClientRect();
  const p = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
  el.currentTime = p * a.dur;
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

/** 折叠的转写文字：hover/点开看全部 */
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
            <video v-if="hasMedia(m)" class="media-video" :src="srcOf(m)" controls preload="metadata"></video>
            <div v-else class="media-miss">［视频］暂时取不到文件</div>
            <div v-if="m.caption" class="cap">{{ m.caption }}</div>
          </template>

          <!-- 语音：App 风格气泡（播放键 + 波形 + 时长 + 转文字） -->
          <template v-else-if="m.kind === 'audio'">
            <div v-if="hasMedia(m)" class="voice-wrap">
              <div class="voice-card" :class="{ playing: audioOf(m).playing }">
                <button class="vc-play" :title="audioOf(m).playing ? '暂停' : '播放'" @click="toggleAudio(m)">
                  <span v-if="audioOf(m).playing" class="vc-pause"><i></i><i></i></span>
                  <span v-else class="vc-tri"></span>
                </button>
                <div class="vc-mid" @click="seekAudio(m, $event)">
                  <div class="vc-bars">
                    <span
                      v-for="i in BARS" :key="i" class="vc-bar"
                      :class="{ lit: barLit(m, i - 1) }"
                      :style="{ height: barHeight(m, i - 1) + 'px' }"
                    ></span>
                  </div>
                  <div class="vc-time">
                    <span>{{ audioOf(m).playing ? fmtSec(audioOf(m).cur) : '0:00' }}</span>
                    <span>{{ fmtSec(audioOf(m).dur) }}</span>
                  </div>
                </div>
                <span class="vc-mic">🎙</span>
              </div>
              <audio
                :data-mid="m.id" :src="srcOf(m)" preload="metadata"
                @loadedmetadata="onAudioEvent(m, $event)" @durationchange="onAudioEvent(m, $event)"
                @timeupdate="onAudioEvent(m, $event)" @play="onAudioEvent(m, $event)"
                @pause="onAudioEvent(m, $event)" @ended="onAudioEvent(m, $event)"
              ></audio>

              <div v-if="m.transcript?.text" class="vc-text" @click="toggleTranscript(m)" :title="openTranscript[m.id] ? '点击收起' : '点击展开全文'">
                <span class="tag">转文字</span>
                <span class="vc-text-body" :class="{ clamp: !openTranscript[m.id] }">{{ m.transcript.text }}</span>
              </div>
              <button
                v-else class="tbtn vc-tr"
                :disabled="transcribing[m.id]"
                @click="doTranscribe(m)"
              >{{ transcribing[m.id] ? '转写中…' : '📝 转成文字' }}</button>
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
                <span class="fc-name">{{ m.location.name || '共享位置' }}</span>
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
.body-text{ white-space:pre-wrap; word-break:break-word }

.media-img{ max-width:280px; border-radius:8px; overflow:hidden; background:var(--el-fill-color-light) }
.media-img .el-image{ width:100%; height:auto; display:block }
.media-img :deep(img){ max-height:320px; object-fit:cover }
.media-img.sticker{ max-width:150px; background:transparent }
.media-miss{ font-size:12.5px; color:var(--mut); padding:4px 0 }
.media-video{ max-width:320px; width:100%; border-radius:8px; display:block }

/* ---- App 风格语音气泡：白卡 / 圆角大 / 播键主色 / 波形 / 时长 ---- */
.voice-wrap{ display:flex; flex-direction:column; gap:6px }
.voice-card{
  display:flex; align-items:center; gap:10px;
  min-width:230px; max-width:300px; padding:10px 12px;
  background:#fff; border:1px solid #e4e8ee; border-radius:16px; border-bottom-right-radius:6px;
  box-shadow:0 1px 3px rgba(18,28,45,.06);
}
/* 我方语音用绿色系，更贴合 WhatsApp「我这侧」气泡 */
.msg.out .voice-card{ background:#e9f7ef; border-color:#cfe8d8; border-bottom-right-radius:16px; border-bottom-left-radius:6px }
.vc-play{
  flex:0 0 40px; width:40px; height:40px; border-radius:50%; border:0; cursor:pointer;
  background:var(--el-color-primary,#2f6db5); color:#fff; display:flex; align-items:center; justify-content:center;
  box-shadow:0 2px 6px rgba(47,109,181,.35); transition:transform .12s;
}
.vc-play:hover{ transform:scale(1.05) }
.msg.out .vc-play{ background:#22a15c; box-shadow:0 2px 6px rgba(34,161,92,.35) }
.vc-tri{ display:block; width:0; height:0; border-left:11px solid #fff; border-top:7px solid transparent; border-bottom:7px solid transparent; margin-left:2px }
.vc-pause{ display:flex; gap:4px }
.vc-pause i{ width:3px; height:14px; background:#fff; border-radius:2px }
.vc-mid{ flex:1; min-width:0; cursor:pointer }
.vc-bars{ display:flex; align-items:center; gap:2.5px; height:28px }
.vc-bar{ width:3px; border-radius:2px; background:#cdd6e0; flex:0 0 3px; transition:background .15s }
.vc-bar.lit{ background:var(--el-color-primary,#2f6db5) }
.msg.out .vc-bar.lit{ background:#1f8f4f }
.vc-time{ display:flex; justify-content:space-between; font-size:10.5px; color:var(--mut); margin-top:1px; font-variant-numeric:tabular-nums }
.vc-mic{ font-size:13px; opacity:.55 }
.vc-text{
  display:flex; align-items:flex-start; gap:6px; font-size:12.5px; line-height:1.5;
  background:#f4f8fb; border:1px solid #e3ecf4; border-radius:10px; padding:7px 9px; cursor:pointer;
}
.vc-text .tag{ flex:0 0 auto; font-size:10.5px; padding:0 5px; border-radius:4px; background:#e0ecf7; color:#3a6a99; margin-top:1px }
.vc-text-body.clamp{ display:-webkit-box; -webkit-line-clamp:3; -webkit-box-orient:vertical; overflow:hidden }
.vc-tr{ align-self:flex-start; border:0; background:none; color:#2f6db5; cursor:pointer; font-size:12px; padding:0 2px }
.vc-tr:disabled{ opacity:.5; cursor:default }
.cap{ margin-top:6px }

.file-card,.loc-card{ display:flex; align-items:center; gap:10px; min-width:200px; max-width:300px;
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
