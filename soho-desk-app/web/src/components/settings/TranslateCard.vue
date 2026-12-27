<script setup>
/** 翻译与 AI 模型：收信翻译配置 + 模型池 + 试译 */
import { computed, ref } from 'vue';
import { store, loadState } from '../../stores/app.js';
import { toast, confirmDelete } from '../../utils/dialog.js';
import { updateSettings, testTranslate as requestTranslateTest } from '../../api/settings.js';
import { langLabelCn } from '../../utils/format.js';
import { tagType } from '../../utils/status.js';
import { LANG_ORDER } from '../../utils/constants.js';
import LlmProviderList from './LlmProviderList.vue';

const s = computed(() => store.state.settings);

const tr = ref({
  provider: store.state.settings.translate.provider,
  target: store.state.settings.translate.target,
  auto: store.state.settings.translate.auto,
  transcribeAuto: store.state.settings.translate.transcribe?.auto === true,
  transcribeProvider: store.state.settings.translate.transcribe?.provider === 'deepseek' ? 'deepseek' : 'compat',
  transcribeBaseUrl: store.state.settings.translate.transcribe?.baseUrl || '',
  transcribeModel: store.state.settings.translate.transcribe?.model || '',
  transcribeKey: '',
  outDefault: store.state.settings.translate.outDefault || 'auto',
  deeplEndpoint: store.state.settings.translate.deepl.endpoint,
  deeplKey: '',
});

const langOpts = computed(() => {
  const avail = s.value?.translate?.targets || LANG_ORDER;
  return [...LANG_ORDER.filter((c) => avail.includes(c)), ...avail.filter((c) => !LANG_ORDER.includes(c))]
    .map((c) => ({ v: c, k: langLabelCn(c) || c }));
});

const isDsStt = computed(() => tr.value.transcribeProvider === 'deepseek');

const testText = ref('Please confirm the delivery date, the balance must reach us before the vessel closes.');
const testOut = ref(null);
const busy = ref(false);

async function saveTranslate() {
  const payload = {
    translate: {
      provider: tr.value.provider,
      target: tr.value.target,
      auto: tr.value.auto,
      transcribe: {
        auto: tr.value.transcribeAuto,
        provider: tr.value.transcribeProvider,
        baseUrl: tr.value.transcribeBaseUrl.trim(),
        model: tr.value.transcribeModel.trim(),
      },
      outDefault: tr.value.outDefault,
      deepl: { endpoint: tr.value.deeplEndpoint },
    },
  };
  if (tr.value.transcribeKey) payload.translate.transcribe.apiKey = tr.value.transcribeKey;
  if (tr.value.deeplKey) payload.translate.deepl.apiKey = tr.value.deeplKey;
  try {
    await updateSettings(payload);
    tr.value.deeplKey = '';
    tr.value.transcribeKey = '';
    await loadState();
    toast('翻译设置已保存', 'ok');
  } catch (e) { toast(e.message, 'error'); }
}

async function clearTranscribeKey() {
  if (!(await confirmDelete('清除已保存的语音转写 API Key？', { confirmText: '清除' }))) return;
  try {
    await updateSettings({ translate: { transcribe: { apiKey: '' } } });
    await loadState();
    toast('已清除语音转写 Key', 'ok');
  } catch (e) { toast(e.message, 'error'); }
}

async function clearKey() {
  if (!(await confirmDelete('清除已保存的 DeepL API Key？', { confirmText: '清除' }))) return;
  try {
    await updateSettings({ translate: { deepl: { apiKey: '' } } });
    await loadState();
    toast('已清除', 'ok');
  } catch (e) { toast(e.message, 'error'); }
}

async function testTranslate() {
  busy.value = true;
  try {
    const r = await requestTranslateTest(testText.value, tr.value.target);
    testOut.value = r;
  } catch (e) { toast(e.message, 'error'); } finally { busy.value = false; }
}
</script>

<template>
  <div class="card">
    <div class="hd"><h3>翻译与 AI 模型</h3><span class="hint">收信翻译 / AI 邮件共用同一个模型池</span></div>
    <div class="bd">
      <div class="banner" :class="{ warn: !s.translate.configured }">
        <span v-if="!s.translate.configured">
          当前 <b>{{ s.translate.label }}</b>：没有 Key 时翻译只返回 <b>MOCK 占位</b>，用于验证链路，不能当译文用。
        </span>
        <span v-else>当前使用 <b>{{ s.translate.label }}</b>，已配置 Key。</span>
        <span class="sp"></span>
        <span class="tiny">Key 只存服务端 data/db.json，前端接口永远只返回“是否已配置”。</span>
      </div>

      <div class="f3" style="grid-template-columns:1fr 1fr">
        <div class="field">
          <label>Provider</label>
          <el-select v-model="tr.provider">
            <el-option label="mock（未配置，占位）" value="mock" />
            <el-option label="LLM（OpenAI 兼容）" value="llm" />
            <el-option label="DeepL" value="deepl" />
          </el-select>
        </div>
        <div class="field">
          <label>目标语言（收信翻译）</label>
          <el-select v-model="tr.target">
            <el-option v-for="t in langOpts" :key="t.v" :label="t.k" :value="t.v" />
          </el-select>
          <div class="tiny" style="margin-top:3px">对方发来的消息一律译成这个语言，默认中文。</div>
        </div>
        <div class="field">
          <label>我方发送默认语种</label>
          <el-select v-model="tr.outDefault">
            <el-option label="跟随对方语种（推荐）" value="auto" />
            <el-option label="不翻译，直接发原文" value="raw" />
            <el-option v-for="t in langOpts" :key="'o' + t.v" :label="t.k" :value="t.v" />
          </el-select>
          <div class="tiny" style="margin-top:3px">默认「跟随对方语种」：德语客户发德语、西语客户发西语。收件箱里每条回复还能单独切换。</div>
        </div>
        <div class="field">
          <label>收到消息后自动翻译</label>
          <el-checkbox v-model="tr.auto" style="margin-top:6px">自动识别对方语言并译成目标语言</el-checkbox>
          <div class="tiny" style="margin-top:3px">开：对方发来即自动出中文，语言由模型判定（一次调用同时做识别+翻译）。关：只在收件箱里手动点翻译。</div>
        </div>
      </div>

      <LlmProviderList v-if="tr.provider === 'llm'" />

      <div v-if="tr.provider === 'deepl'" class="f2">
        <div class="field"><label>Endpoint</label><el-input v-model="tr.deeplEndpoint" placeholder="https://api-free.deepl.com/v2/translate" /></div>
        <div class="field">
          <label>API Key {{ s.translate.deepl.hasKey ? '（已保存，留空不改）' : '' }}</label>
          <div style="display:flex;gap:6px">
            <el-input v-model="tr.deeplKey" type="password" placeholder="xxxxxxxx:fx" />
            <el-button size="small" v-if="s.translate.deepl.hasKey" @click="clearKey()">清除</el-button>
          </div>
        </div>
      </div>

      <div class="hr"></div>
      <div class="sec-t">语音转文字（Speech-to-Text）</div>
      <div class="banner" :class="{ warn: !s.translate.transcribe?.hasKey }" style="margin-bottom:10px">
        <span v-if="s.translate.transcribe?.hasKey">
          已配置转写服务 Key<span v-if="s.translate.transcribe?.usingPoolKey">（复用模型池里的 DeepSeek Key）</span>。
        </span>
        <span v-else>
          未配置转写 Key。可选：① 服务类型选「DeepSeek 语音识别」，自动复用模型池里的 DeepSeek Key；
          ② 服务类型选「OpenAI 兼容」，填 OpenAI Whisper / Groq / 硅基流动等支持 <code>/audio/transcriptions</code> 的 Key。
        </span>
      </div>
      <div class="f3" style="grid-template-columns:1fr 1fr">
        <div class="field">
          <label>服务类型</label>
          <el-select v-model="tr.transcribeProvider">
            <el-option label="OpenAI 兼容（/audio/transcriptions）" value="compat" />
            <el-option label="DeepSeek 语音识别（/v1/tools/asr，≤120 秒）" value="deepseek" />
          </el-select>
          <div class="tiny" style="margin-top:3px">
            {{ isDsStt
              ? 'DeepSeek 语音识别：无需模型名，支持 16 位 PCM WAV / OGG Opus，单次 ≤120 秒、≤8MB，按音频时长计费（约 0.39–0.78 元/小时）'
              : 'OpenAI 兼容接口：OpenAI Whisper、Groq、硅基流动、自建 faster-whisper 等' }}
          </div>
        </div>
        <div class="field">
          <label>转写服务 Base URL</label>
          <el-input v-model="tr.transcribeBaseUrl" :placeholder="isDsStt ? 'https://api.deepseek.com/v1' : 'https://api.openai.com/v1'" />
          <div class="tiny" style="margin-top:3px">
            {{ isDsStt
              ? '留空默认 https://api.deepseek.com/v1'
              : '留空默认 OpenAI；Groq 填 https://api.groq.com/openai/v1，硅基流动填 https://api.siliconflow.cn/v1' }}
          </div>
        </div>
        <div v-if="!isDsStt" class="field">
          <label>转写模型</label>
          <el-input v-model="tr.transcribeModel" placeholder="whisper-1" />
          <div class="tiny" style="margin-top:3px">OpenAI：whisper-1 / gpt-4o-mini-transcribe；Groq：whisper-large-v3；硅基流动：FunAudioLLM/SenseVoiceSmall</div>
        </div>
        <div class="field">
          <label>
            转写 API Key
            {{ s.translate.transcribe?.hasOwnKey ? '（已保存，留空不改）' : (isDsStt ? '（可留空，复用模型池 DeepSeek Key）' : '') }}
          </label>
          <div style="display:flex;gap:6px">
            <el-input v-model="tr.transcribeKey" type="password" :placeholder="isDsStt ? '留空则用模型池的 DeepSeek Key' : 'sk-...'" />
            <el-button size="small" v-if="s.translate.transcribe?.hasOwnKey" @click="clearTranscribeKey()">清除</el-button>
          </div>
        </div>
        <div class="field">
          <label>自动转写</label>
          <el-checkbox v-model="tr.transcribeAuto" style="margin-top:6px">收到语音后自动转写文字</el-checkbox>
          <div class="tiny" style="margin-top:3px">默认关闭节省额度；关闭后仍可在收件箱手动点语音转写。</div>
        </div>
      </div>

      <div class="hr"></div>
      <div class="sec-t">测试</div>
      <div style="display:flex;gap:8px;align-items:flex-start">
        <el-input v-model="testText" placeholder="输入一句英文试翻" />
        <el-button type="primary" :disabled="busy" @click="testTranslate">{{ busy ? '翻译中…' : '试译' }}</el-button>
        <el-button @click="saveTranslate">保存配置</el-button>
      </div>
      <div v-if="testOut" class="note" style="margin-top:10px">
        <div v-if="testOut.ok">
          <el-tag :type="tagType(testOut.mocked ? 'b-mock' : 'b-green')" :class="{ 'b-mock': testOut.mocked }">{{ testOut.mocked ? 'MOCK 占位' : '真实译文' }}</el-tag>
          <span class="tiny" style="margin-left:6px">{{ testOut.provider }}</span>
          <div style="margin-top:6px">{{ testOut.text }}</div>
          <div v-if="testOut.reason" class="tiny" style="margin-top:6px;color:var(--warn)">{{ testOut.reason }}</div>
        </div>
        <div v-else style="color:var(--dan)">失败：{{ testOut.reason }}</div>
      </div>
    </div>
  </div>
</template>
