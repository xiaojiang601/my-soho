<script setup>
/**
 * PI 预览 + 导出 PDF。
 *
 * 默认走轻量 HTML 预览（和报价单一致），点导出时才把同一份 HTML 交给 Chrome 渲染成 PDF。
 * 若后端进程还没重启、没有 /preview 接口，则自动回退到 PDF blob 预览，避免弹窗白屏。
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import BaseModal from '../common/BaseModal.vue';
import { exportPiPdf, fetchPiSheet, piPreviewUrl } from '../../api/pis.js';
import { toast } from '../../utils/dialog.js';
import { saveBlob } from '../../utils/download.js';
import { LANG_ORDER } from '../../utils/constants.js';
import { langLabelCn } from '../../utils/format.js';

const props = defineProps({ pi: { type: Object, required: true } });
const emit = defineEmits(['close']);

const meta = ref(null);
const lang = ref('');
const mode = ref('html');
const blobUrl = ref('');
const metaLoading = ref(false);
const frameLoading = ref(true);
const exporting = ref(false);

const langOpts = LANG_ORDER.map((c) => ({ code: c, label: langLabelCn(c) || c }));
const previewSrc = computed(() => (mode.value === 'blob' ? blobUrl.value : piPreviewUrl(props.pi.id, lang.value)));

const sourceText = computed(() => {
  const s = meta.value?.labelsSource;
  if (s === 'builtin') return '内置文案';
  if (s === 'cache') return '缓存文案';
  if (s === 'llm') return '本次由模型翻译并已缓存';
  if (s === 'fallback') return '未取到该语种，已退回英文';
  return '';
});

let currentBlob = null;
let currentName = '';
let blobSeq = 0;

function releaseBlob() {
  if (blobUrl.value) URL.revokeObjectURL(blobUrl.value);
  blobUrl.value = '';
  currentBlob = null;
  currentName = '';
}

/** 兜底：后端没有预览接口时，直接拿 PDF 字节流做 blob 预览 */
async function loadBlob(code = '') {
  const my = ++blobSeq;
  frameLoading.value = true;
  releaseBlob();
  try {
    const { blob, filename, meta: docMeta } = await exportPiPdf(props.pi.id, code);
    if (my !== blobSeq) return;
    currentBlob = blob;
    currentName = filename || `${props.pi.no || 'PI'}.pdf`;
    meta.value = {
      lang: docMeta.lang,
      langLabel: langLabelCn(docMeta.lang) || docMeta.lang,
      labelsSource: '',
      labelsReason: docMeta.note,
    };
    blobUrl.value = URL.createObjectURL(blob);
    if (docMeta?.note) toast(docMeta.note, 'info');
  } catch (e) {
    if (my === blobSeq) toast(e.message, 'error');
  } finally {
    if (my === blobSeq) frameLoading.value = false;
  }
}

async function loadMeta(code = '') {
  metaLoading.value = true;
  try {
    meta.value = await fetchPiSheet(props.pi.id, code);
    if (meta.value.labelsReason) toast(meta.value.labelsReason, 'info');
  } catch (e) {
    if (e.status === 404) {
      mode.value = 'blob';
      await loadBlob(code);
    } else {
      toast(e.message, 'error');
    }
  } finally {
    metaLoading.value = false;
  }
}

function pick(code) {
  lang.value = code;
  frameLoading.value = true;
  if (mode.value === 'blob') loadBlob(code);
  else loadMeta(code);
}

/** 导出：blob 兜底时复用已生成的 PDF，HTML 预览时现导出 */
async function doExport() {
  if (exporting.value) return;
  if (mode.value === 'blob' && currentBlob) {
    saveBlob(currentBlob, currentName);
    toast(`已导出 ${currentName}`, 'ok');
    return;
  }
  exporting.value = true;
  try {
    const { blob, filename, meta: docMeta } = await exportPiPdf(props.pi.id, lang.value);
    const name = filename || `${props.pi.no || 'PI'}.pdf`;
    saveBlob(blob, name);
    if (docMeta?.note) toast(docMeta.note, 'info');
    else toast(`已导出 ${name}`, 'ok');
  } catch (e) {
    toast(e.message, 'error');
  } finally {
    exporting.value = false;
  }
}

onMounted(() => loadMeta(''));
onBeforeUnmount(releaseBlob);
</script>

<template>
  <BaseModal :title="'PI · ' + (pi.no || '')" wide @close="emit('close')">
    <div class="sheet-frame">
      <iframe
        :src="previewSrc"
        class="sheet-pdf"
        title="PI 预览"
        @load="frameLoading = false"
      ></iframe>
      <div v-if="frameLoading" class="sheet-loading tiny">正在生成预览…</div>
    </div>

    <template #footer>
      <div class="sheet-ft">
        <el-select :model-value="lang" size="small" style="width:196px" placeholder="自动（按客户）" @change="pick">
          <el-option label="自动（按客户）" value="" />
          <el-option v-for="l in langOpts" :key="l.code" :label="l.label" :value="l.code" />
        </el-select>
        <span class="tiny">
          <template v-if="metaLoading">正在准备文案…</template>
          <template v-else-if="meta">
            {{ meta.langLabel }}<template v-if="sourceText"> · {{ sourceText }}</template>
            <template v-if="meta.labelsSource === 'fallback'">· 可在「设置」配置模型后重试</template>
          </template>
        </span>
        <div style="flex:1"></div>
        <el-button @click="emit('close')">关闭</el-button>
        <el-button type="primary" :loading="exporting" @click="doExport">导出 PDF</el-button>
      </div>
    </template>
  </BaseModal>
</template>

<style scoped>
.sheet-ft{display:flex;align-items:center;gap:8px;width:100%}
.sheet-frame{position:relative;border:1px solid var(--bd2);border-radius:10px;overflow:hidden;background:#eef1f5}
.sheet-pdf{display:block;width:100%;height:min(62vh,620px);border:0}
.sheet-loading{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:#f7f8fa}
</style>
