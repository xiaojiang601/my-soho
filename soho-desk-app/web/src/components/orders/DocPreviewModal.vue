<script setup>
/**
 * 单证预览弹窗：PI / 商业发票 CI / 装箱单 PL 共用。
 *
 * iframe 加载后端 HTML 预览（秒开，不调 Chrome），确认后点底部「导出 PDF」
 * 才走浏览器引擎生成文件，和 PI 列表/报价单同一套交互。
 * Teleport 到 body，避免被 el-drawer 的层级盖住。
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { exportCiPdf, exportPlPdf, shipDocPreviewUrl } from '../../api/trade.js';
import { exportPiPdf, piPreviewUrl } from '../../api/pis.js';
import { toast } from '../../utils/dialog.js';
import { saveBlob } from '../../utils/download.js';
import { LANG_ORDER } from '../../utils/constants.js';
import { langLabelCn } from '../../utils/format.js';

const TITLES = { pi: 'PI 形式发票', ci: '商业发票 CI', pl: '装箱单 PL' };

const props = defineProps({
  pi: { type: Object, required: true },
  kind: { type: String, default: 'ci' }, // 'pi' | 'ci' | 'pl'
});
const emit = defineEmits(['close']);

const title = computed(() => TITLES[props.kind] || '单证');

const frameLoading = ref(true);
const exporting = ref(false);

/** 仅 PI 可切换抬头语种（CI/PL 固定英文，见 shipdoc.js）；'' = 自动（按客户） */
const lang = ref(props.pi.lang || '');
const langOpts = LANG_ORDER.map((c) => ({ code: c, label: langLabelCn(c) || c }));
function pickLang(code) {
  if (code === lang.value) return;
  lang.value = code;
  frameLoading.value = true;
}

const previewUrl = computed(() =>
  props.kind === 'pi'
    ? piPreviewUrl(props.pi.id, lang.value)
    : shipDocPreviewUrl(props.pi.id, props.kind),
);

async function doExport() {
  if (exporting.value) return;
  exporting.value = true;
  try {
    const { blob, filename } =
      props.kind === 'pi'
        ? await exportPiPdf(props.pi.id, lang.value)
        : props.kind === 'ci'
          ? await exportCiPdf(props.pi.id)
          : await exportPlPdf(props.pi.id);
    const name = filename || `${props.kind.toUpperCase()}-${props.pi.no || 'doc'}.pdf`;
    saveBlob(blob, name);
    toast(`已导出 ${name}`, 'ok');
  } catch (e) {
    toast(e.message, 'error');
  } finally {
    exporting.value = false;
  }
}

function onKey(e) {
  if (e.key === 'Escape') emit('close');
}
onMounted(() => window.addEventListener('keydown', onKey));
onBeforeUnmount(() => window.removeEventListener('keydown', onKey));
</script>

<template>
  <Teleport to="body">
    <div class="dp-mask" @click="emit('close')">
      <div class="dp-dlg" role="dialog" :aria-label="title + ' 预览'" @click.stop>
        <header class="dp-hd">
          <span class="dp-t">{{ title }} · {{ pi.no }}</span>
          <button class="dp-x" type="button" title="关闭" @click="emit('close')">✕</button>
        </header>
        <div class="dp-frame">
          <iframe
            :src="previewUrl"
            class="dp-pdf"
            :title="title + ' 预览'"
            @load="frameLoading = false"
          ></iframe>
          <div v-if="frameLoading" class="dp-loading tiny">正在生成预览…</div>
        </div>
        <footer class="dp-ft">
          <el-select
            v-if="kind === 'pi'"
            :model-value="lang"
            size="small"
            class="dp-lang"
            popper-class="dp-lang-popper"
            placeholder="自动（按客户）"
            @change="pickLang"
          >
            <el-option label="自动（按客户）" value="" />
            <el-option v-for="l in langOpts" :key="l.code" :label="l.label" :value="l.code" />
          </el-select>
          <span class="tiny">预览与导出版式一致；改过包装 / 船务数据后关闭重开即为最新。</span>
          <el-button @click="emit('close')">关闭</el-button>
          <el-button type="primary" :loading="exporting" @click="doExport">导出 PDF</el-button>
        </footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
/* z-index 要比 el-drawer(2000+) 高，弹窗才能浮在抽屉上 */
.dp-mask {
  position: fixed;
  inset: 0;
  z-index: 3000;
  background: rgba(15, 23, 32, 0.45);
  display: grid;
  place-items: center;
  padding: 24px;
}
.dp-dlg {
  width: min(920px, 94vw);
  max-height: 92vh;
  display: flex;
  flex-direction: column;
  background: var(--card, #fff);
  border-radius: 12px;
  box-shadow: 0 12px 40px rgba(15, 23, 32, 0.25);
  overflow: hidden;
}
.dp-hd {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px;
  border-bottom: 1px solid var(--bd2, #e8ecf1);
}
.dp-t {
  font-weight: 600;
  font-size: 14px;
  color: var(--ink);
}
.dp-x {
  width: 26px;
  height: 26px;
  border: 0;
  background: transparent;
  color: var(--mut);
  cursor: pointer;
  font-size: 14px;
  border-radius: 6px;
}
.dp-x:hover {
  background: #f1f4f7;
  color: var(--ink);
}
.dp-frame {
  position: relative;
  background: #eef1f5;
}
.dp-pdf {
  display: block;
  width: 100%;
  height: min(66vh, 640px);
  border: 0;
}
.dp-loading {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #f7f8fa;
}
.dp-ft {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  padding: 10px 14px;
  border-top: 1px solid var(--bd2, #e8ecf1);
}
.dp-lang {
  width: 196px;
}
.dp-ft .tiny {
  margin-right: auto;
}
</style>
