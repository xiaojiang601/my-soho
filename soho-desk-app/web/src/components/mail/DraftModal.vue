<script setup>
import { computed, ref, watch } from 'vue';
import BaseModal from '../common/BaseModal.vue';
import { draftAiEmail } from '../../api/ai.js';
import { toast } from '../../utils/dialog.js';

const props = defineProps({
  customer: { type: Object, default: null },
  items: { type: Array, default: () => [] },
});
const emit = defineEmits(['close']);

const scenes = [
  { key: 'inquiry', label: '回复新询盘' },
  { key: 'quote', label: '报价与议价' },
  { key: 'sample', label: '样品跟进' },
  { key: 'payment', label: '催款' },
  { key: 'delay', label: '交期延误说明' },
  { key: 'reorder', label: '老客户复购' },
];

const form = ref({ scene: 'inquiry', lang: 'en', tone: 'professional', product: '', qty: '', price: '', amount: '', leadTime: '', incoterm: '', piNo: '' });
const out = ref(null);
const busy = ref(false);
const note = ref('');

const lastPi = computed(() => props.items.filter((p) => p.custId === props.customer?.id).sort((a, b) => String(b.date).localeCompare(String(a.date)))[0] || null);

watch(lastPi, (p) => {
  if (!p) return;
  form.value.product = p.items?.[0]?.d || '';
  form.value.qty = p.items?.[0]?.q || '';
  form.value.price = p.items?.[0]?.u || '';
  form.value.piNo = p.no || '';
  form.value.incoterm = p.incoterm || '';
}, { immediate: true });

async function generate() {
  busy.value = true;
  try {
    const data = await draftAiEmail({
      scene: form.value.scene,
      customerId: props.customer?.id,
      lang: form.value.lang,
      tone: form.value.tone,
      extra: { ...form.value },
    });
    out.value = { subject: data.subject, body: data.body };
    note.value = data.note || ('生成方式：' + data.provider);
  } catch (e) {
    toast(e.message, 'error');
  } finally {
    busy.value = false;
  }
}

async function copyAll() {
  if (!out.value) return;
  const text = `SUBJECT: ${out.value.subject}\n\n${out.value.body}`;
  try {
    await navigator.clipboard.writeText(text);
    toast('已复制到剪贴板', 'ok');
  } catch {
    toast('复制失败，请手动选中文本', 'error');
  }
}

function mailto() {
  if (!out.value || !props.customer?.email) return toast('该客户没有邮箱', 'error');
  const url = `mailto:${props.customer.email}?subject=${encodeURIComponent(out.value.subject)}&body=${encodeURIComponent(out.value.body)}`;
  location.href = url;
}
</script>

<template>
  <BaseModal :title="'写邮件 · ' + (customer?.company || '')" wide ok-text="生成草稿" @close="$emit('close')" @ok="generate">
    <div class="f3">
      <div class="field">
        <label>场景</label>
        <el-select v-model="form.scene">
          <el-option v-for="s in scenes" :key="s.key" :label="s.label" :value="s.key" />
        </el-select>
      </div>
      <div class="field">
        <label>语言</label>
        <el-select v-model="form.lang">
          <el-option label="English" value="en" />
          <el-option label="中文" value="zh" />
        </el-select>
      </div>
      <div class="field">
        <label>语气</label>
        <el-select v-model="form.tone">
          <el-option label="专业克制" value="professional" />
          <el-option label="温和亲和" value="warm" />
          <el-option label="坚定推进" value="firm" />
        </el-select>
      </div>
    </div>
    <div class="f3">
      <div class="field"><label>产品</label><el-input v-model="form.product" placeholder="Hydraulic pump HP-200" /></div>
      <div class="field"><label>数量</label><el-input v-model="form.qty" placeholder="200" /></div>
      <div class="field"><label>单价</label><el-input v-model="form.price" placeholder="186" /></div>
    </div>
    <div class="f3">
      <div class="field"><label>PI 号</label><el-input v-model="form.piNo" placeholder="PI-20261203-01" /></div>
      <div class="field"><label>交期 / 出货日</label><el-input v-model="form.leadTime" placeholder="25 days after deposit" /></div>
      <div class="field"><label>待结金额</label><el-input v-model="form.amount" placeholder="USD 15036.00" /></div>
    </div>

    <div v-if="note" class="note" style="margin-bottom:10px">{{ note }}</div>

    <template v-if="out">
      <div class="hr"></div>
      <div class="field">
        <label>主题行</label>
        <el-input v-model="out.subject" />
      </div>
      <div class="field">
        <label>正文（可直接改）</label>
        <el-input v-model="out.body" type="textarea" :rows="14" />
      </div>
      <div style="display:flex;gap:8px">
        <el-button size="small" @click="copyAll">复制全文</el-button>
        <el-button size="small" :disabled="!customer?.email" @click="mailto">在邮件客户端打开</el-button>
        <span class="tiny" style="align-self:center">收件人：{{ customer?.email || '未填写' }}</span>
      </div>
    </template>
    <div v-else class="tiny">
      生成后会给出可编辑的主题与正文。未配置 LLM Key 时使用本地模板，同样可以直接发送；配置 Key 后可按客户上下文定制。
    </div>
    <template #footer>
      <el-button @click="$emit('close')">关闭</el-button>
      <el-button type="primary" :disabled="busy" @click="generate">{{ busy ? '生成中…' : (out ? '重新生成' : '生成草稿') }}</el-button>
    </template>
  </BaseModal>
</template>
