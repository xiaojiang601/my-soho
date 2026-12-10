<script setup>
import { computed, ref, watch } from 'vue';
import BaseModal from '../common/BaseModal.vue';
import { sendTemplate } from '../../stores/app.js';
import { toast } from '../../utils/dialog.js';
import { renderTemplate, firstNameOf } from '../../utils/text.js';
import { waLangLabel, waLangFor } from '../../utils/format.js';
import { WA_LANGS } from '../../utils/constants.js';

const props = defineProps({
  conv: { type: Object, required: true },
  customer: { type: Object, default: null },
  templates: { type: Array, default: () => [] },
  sellerName: { type: String, default: '' },
  configured: { type: Boolean, default: false },
});
const emit = defineEmits(['close', 'sent']);

const list = computed(() => props.templates.filter((t) => t.enabled !== false));
const pickedId = ref(list.value[0]?.id || '');
const picked = computed(() => list.value.find((t) => t.id === pickedId.value) || list.value[0] || null);

function defaults(t) {
  const out = {};
  for (const p of t?.params || []) {
    if (p.key === 'contact') out[p.key] = firstNameOf(props.customer?.name || props.conv.name || '');
    // 抬头末尾的点交给模板里的标点，避免出现 "Co., Ltd.."
    else if (p.key === 'company') out[p.key] = String(props.sellerName || '').replace(/[.．]\s*$/, '');
    else out[p.key] = '';
  }
  return out;
}

const values = ref(defaults(picked.value));
const busy = ref(false);

/**
 * 发送语种 = WhatsApp 模板的 language.code。
 * 模板消息按语言分版本，这里选的语种必须在 Meta 后台为该模板审核通过，否则报 132001。
 */
const sendLang = ref('');
// 换模板时回到该模板自带的语种：正文与变量个数都是按那个版本核对的
watch(picked, (t) => { sendLang.value = t?.lang || 'en_US'; }, { immediate: true });

/** 客户语种对应的模板语言码，做成「跟随客户」快捷项 */
const peerWa = computed(() => waLangFor(props.conv?.peerLang));

const langOpts = computed(() => {
  const rows = WA_LANGS.slice();
  const own = picked.value?.lang;
  // 自定义模板可能填了表外的语言码，补一条，免得选中后下拉显示空白
  if (own && !rows.some(([c]) => c === own)) {
    rows.unshift([own, own, '']);
  }
  return rows;
});

/** 选出的是模板自带语种以外的语言：本地没有那份正文，要提示人去 Meta 后台核对 */
const offLang = computed(() => !!picked.value && !!sendLang.value && sendLang.value !== picked.value.lang);

function pick(t) {
  pickedId.value = t.id;
  values.value = defaults(t);
}

const params = computed(() => (picked.value?.params || []).map((p) => values.value[p.key] || ''));
const missing = computed(() => (picked.value?.params || []).filter((p) => !values.value[p.key]));
const previewEn = computed(() => renderTemplate(picked.value?.body, params.value));
const previewZh = computed(() => renderTemplate(picked.value?.bodyZh, params.value));

async function submit() {
  if (!picked.value) return;
  if (missing.value.length) return toast('请先填写：' + missing.value.map((p) => p.label).join('、'), 'error');
  busy.value = true;
  try {
    const r = await sendTemplate(picked.value.id, params.value, sendLang.value);
    if (r.delivered) toast('模板消息已发出', 'ok');
    else toast('未能真实发出，已存为草稿：' + (r.error || '渠道未配置'), 'error');
    emit('sent', r);
    emit('close');
  } catch (e) {
    toast(e.message, 'error');
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <BaseModal :title="'WhatsApp 模板消息 · ' + (conv.name || conv.externalId)" wide @close="$emit('close')">
    <div class="warnbox" :class="{ ok: configured }">
      <template v-if="configured">
        模板消息<b>不受 24 小时窗口限制</b>，首触、长期没回音都能发；发出后对方回复即可自由聊。
      </template>
      <template v-else>
        渠道未配置 Token：现在点发送只会<b>存为草稿</b>，不会真的发到 WhatsApp。
      </template>
    </div>

    <div class="field">
      <label>发送语种</label>
      <el-select v-model="sendLang" filterable style="width:100%">
        <el-option v-if="peerWa" :label="`跟随客户 · ${waLangLabel(peerWa)}`" :value="peerWa" />
        <el-option
          v-for="l in langOpts" :key="l[0]" :value="l[0]"
          :label="l[2] ? `${l[1]} · ${l[2]}` : l[1]"
        />
      </el-select>
      <div class="tiny" style="margin-top:4px">
        WhatsApp 模板按语言分版本，所选语种要在 Meta 后台为模板 <code>{{ picked?.name }}</code> 审核通过才能发出。
        <template v-if="offLang">
          该模板本地登记的是 <b>{{ waLangLabel(picked?.lang) }}</b>；换成
          <b>{{ waLangLabel(sendLang) }}</b> 后，正文以 Meta 后台该语种版本为准，下面的预览仍是
          {{ waLangLabel(picked?.lang) }} 版，只用来核对变量位置。
        </template>
      </div>
    </div>

    <div class="field">
      <label>选择模板</label>
      <div v-for="t in list" :key="t.id" class="tpl" :class="{ on: t.id === pickedId }" @click="pick(t)">
        <div class="tpl-hd">
          <b>{{ t.label }}</b>
          <el-tag type="primary" v-if="t.builtin">内置</el-tag>
          <el-tag type="info">{{ waLangLabel(t.lang) }}</el-tag>
          <span class="sp" style="flex:1"></span>
          <span class="tiny">{{ t.name }}</span>
        </div>
        <div class="tiny" style="margin-top:3px">{{ t.about }}</div>
      </div>
    </div>

    <div class="f2" v-if="picked?.params?.length">
      <div class="field" v-for="p in picked.params" :key="p.key">
        <label>{{ p.label }} <span class="tiny">（{{ p.key === 'contact' ? '对方称呼' : p.key === 'company' ? '我方抬头' : '自定义' }}）</span></label>
        <el-input v-model="values[p.key]" :placeholder="p.example" />
      </div>
    </div>

    <div class="hr"></div>
    <div class="sec-t">模板正文 <span class="tiny" style="font-weight:400">（本地存的是 {{ waLangLabel(picked?.lang) }} 版，须与 Meta 后台同名模板逐字一致）</span></div>
    <div class="pv">{{ previewEn }}</div>
    <div class="sec-t" style="margin-top:10px">中文对照 <span class="tiny" style="font-weight:400">（只在这里给你看，不发给对方）</span></div>
    <div class="pv zh">{{ previewZh }}</div>

    <template #footer>
      <span class="tiny" style="align-self:center">
        {{ picked ? `发送语种 ${waLangLabel(sendLang)} · 变量 ${picked.params.length} 个` : '' }}
      </span>
      <span style="flex:1"></span>
      <el-button @click="$emit('close')">取消</el-button>
      <el-button type="primary" :disabled="busy || !picked" @click="submit">
        {{ busy ? '发送中…' : (configured ? '发送模板消息' : '存为草稿') }}
      </el-button>
    </template>
  </BaseModal>
</template>

<style scoped>
.warnbox{background:#fdf6e7;border:1px solid #f0e0bd;color:#7a5612;border-radius:8px;padding:9px 11px;font-size:12.5px;line-height:1.6;margin-bottom:12px}
.warnbox.ok{background:#f2f8f4;border-color:#cfe3d6;color:#2f6b45}
.tpl{border:1px solid var(--bd);border-radius:9px;padding:9px 11px;margin-bottom:8px;cursor:pointer;background:#fbfcfd}
.tpl:hover{border-color:#b9ccd9}
.tpl.on{border-color:var(--pri);background:#f4f8fb;box-shadow:0 0 0 1px var(--pri) inset}
.tpl-hd{display:flex;align-items:center;gap:7px;font-size:13px}
.pv{background:#f7f8fa;border:1px solid var(--bd2);border-radius:8px;padding:10px 12px;font-size:12.5px;line-height:1.72;white-space:pre-wrap;word-break:break-word}
.pv.zh{background:#f8fbf9;border-color:#dde9e1}
</style>
