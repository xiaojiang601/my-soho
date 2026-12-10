<script setup>
/**
 * 报价单预览 + 导出 PDF。
 *
 * 预览用 iframe 直接加载服务端那份 HTML，导出用同一份 HTML 交给 Chrome 渲染，
 * 所以「看到什么就导出什么」，不存在预览与 PDF 两套版式各改各的问题。
 * 语种默认按客户国家 / 会话语种推断，可手动切换。
 */
import { computed, onMounted, ref } from 'vue';
import BaseModal from '../common/BaseModal.vue';
import { exportQuotePdf, fetchQuoteSheet, quotePreviewUrl } from '../../api/quotes.js';
import { toast } from '../../utils/dialog.js';
import { saveBlob } from '../../utils/download.js';
import { LANG_ORDER } from '../../utils/constants.js';
import { langLabelCn } from '../../utils/format.js';

const props = defineProps({ quote: { type: Object, required: true } });
const emit = defineEmits(['close']);

const meta = ref(null);
const lang = ref('');
const metaLoading = ref(false);
const frameLoading = ref(true);
const exporting = ref(false);

const langOpts = LANG_ORDER.map((c) => ({ code: c, label: langLabelCn(c) || c }));
const previewSrc = computed(() => quotePreviewUrl(props.quote.id, lang.value));

const sourceText = computed(() => {
  const s = meta.value?.labelsSource;
  if (s === 'builtin') return '内置文案';
  if (s === 'cache') return '缓存文案';
  if (s === 'llm') return '本次由模型翻译并已缓存';
  if (s === 'fallback') return '未取到该语种，已退回英文';
  return '';
});

async function loadMeta(code = '') {
  metaLoading.value = true;
  try {
    meta.value = await fetchQuoteSheet(props.quote.id, code);
    if (meta.value.labelsReason) toast(meta.value.labelsReason, 'info');
  } catch (e) {
    toast(e.message, 'error');
  } finally {
    metaLoading.value = false;
  }
}

function pick(code) {
  lang.value = code;
  frameLoading.value = true;
  loadMeta(code);
}

/** 导出：拿服务端生成的 .pdf 直接下载 */
async function doExport() {
  if (exporting.value) return;
  exporting.value = true;
  try {
    const { blob, filename } = await exportQuotePdf(props.quote.id, lang.value);
    const name = filename || `${props.quote.no || 'quotation'}.pdf`;
    saveBlob(blob, name);
    toast(`已导出 ${name}`, 'ok');
  } catch (e) {
    toast(e.message, 'error');
  } finally {
    exporting.value = false;
  }
}

onMounted(() => loadMeta(''));
</script>

<template>
  <BaseModal :title="'报价单 · ' + (quote.no || '')" wide @close="emit('close')">
    <div class="sheet-frame">
      <iframe
        :src="previewSrc"
        class="sheet-pdf"
        title="报价单预览"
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
            {{ meta.langLabel }} · {{ sourceText }}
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
