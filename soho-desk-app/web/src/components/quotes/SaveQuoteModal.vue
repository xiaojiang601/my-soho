<script setup>
/** 留档 / 编辑报价：多行明细 + 贸易条款，保存后即可打印成客户版报价单 */
import { computed, ref } from 'vue';
import BaseModal from '../common/BaseModal.vue';
import { createQuote, updateQuote } from '../../api/quotes.js';
import { loadState, store } from '../../stores/app.js';
import { toast } from '../../utils/dialog.js';
import { CURS, INCOTERMS } from '../../utils/constants.js';
import { nowStamp } from '../../utils/date.js';
import { money } from '../../utils/format.js';
import { countryLabel } from '../../utils/geo.js';

const props = defineProps({
  /** 折算器快照 { cur, price, qty, cnyBase, rate, buf } */
  draft: { type: Object, default: () => ({}) },
  /** 编辑已有报价时传入 */
  quote: { type: Object, default: null },
});
const emit = defineEmits(['close', 'saved']);

const editing = computed(() => !!props.quote);

const form = ref(editing.value
  ? {
      custId: props.quote.custId || '',
      cur: props.quote.cur || 'USD',
      valid: props.quote.valid || 15,
      date: props.quote.date || nowStamp(),
      incoterm: props.quote.incoterm || 'FOB',
      payment: props.quote.payment || '',
      delivery: props.quote.delivery || '',
      notes: props.quote.notes || '',
      items: (props.quote.items || []).map((i) => ({ d: i.d, q: i.q, u: i.u })),
    }
  : {
      custId: props.draft.siteItems ? (props.draft.custId || '') : (store.state.customers[0]?.id || ''),
      cur: props.draft.cur || 'USD',
      valid: 15,
      date: nowStamp(),
      incoterm: 'FOB',
      payment: '',
      delivery: '',
      notes: '',
      items: props.draft.siteItems || [{ d: '', q: props.draft.qty || 0, u: props.draft.price || 0 }],
    });

const total = computed(() => form.value.items.reduce((s, i) => s + (Number(i.q) || 0) * (Number(i.u) || 0), 0));

function addItem() { form.value.items.push({ d: '', q: 0, u: 0 }); }
function removeItem(i) { form.value.items.splice(i, 1); }

async function save() {
  const items = form.value.items.filter((i) => i.d || Number(i.q) || Number(i.u));
  if (!items.length) return toast('至少填写一行明细', 'error');
  if (!form.value.custId) return toast('请选择客户', 'error');

  if (props.draft?.siteItems && items.some(i => !i.d.trim() || !(Number(i.u)>0) || !(Number(i.q)>0)))
    return toast('请补齐产品、数量和单价', 'error');
  const payload = { ...form.value, items };
  if (!editing.value) {
    payload.cnyBase = props.draft.cnyBase;
    payload.rate = props.draft.rate;
  }
  try {
    if (editing.value) await updateQuote(props.quote.id, payload);
    else await createQuote(payload);
    await loadState();
    toast(editing.value ? '报价已更新' : '报价已留档', 'ok');
    emit('saved');
    emit('close');
  } catch (e) { toast(e.message, 'error'); }
}
</script>

<template>
  <BaseModal :title="editing ? '编辑报价 · ' + quote.no : '留档报价'" wide @close="emit('close')" @ok="save">
    <div class="f3">
      <div class="field">
        <label>客户</label>
        <el-select v-model="form.custId" filterable>
          <el-option v-for="c in store.state.customers" :key="c.id" :label="(c.name || c.company) + ' · ' + countryLabel(c.country)" :value="c.id" />
        </el-select>
      </div>
      <div class="field">
        <label>币种</label>
        <el-select v-model="form.cur">
          <el-option v-for="c in CURS" :key="c" :label="c" :value="c" />
        </el-select>
      </div>
      <div class="field">
        <label>报价日</label>
        <el-date-picker v-model="form.date" type="datetime" value-format="YYYY-MM-DD HH:mm:ss" :clearable="false" />
      </div>
    </div>
    <div class="f3">
      <div class="field">
        <label>贸易术语</label>
        <el-select v-model="form.incoterm">
          <el-option v-for="i in INCOTERMS" :key="i" :label="i" :value="i" />
        </el-select>
      </div>
      <div class="field">
        <label>有效期（天）</label>
        <el-input-number v-model="form.valid" :controls="false" :min="1" :max="365" :step="1" :value-on-clear="15" />
      </div>
      <div class="field">
        <label>合计</label>
        <el-input :model-value="money(total, form.cur)" disabled />
      </div>
    </div>

    <div class="hr"></div>
    <div class="sec-t">明细</div>
    <div class="item-row item-head"><span>品名 / 规格</span><span>数量</span><span>单价</span><span></span></div>
    <div v-for="(it, idx) in form.items" :key="idx" class="item-row">
      <el-input v-model="it.d" placeholder="品名 / 规格" />
      <el-input-number v-model="it.q" :controls="false" :min="0" :step="1" :value-on-clear="0" />
      <el-input-number v-model="it.u" :controls="false" :min="0" :step="0.01" :precision="2" :value-on-clear="0" />
      <el-button class="del" text type="danger" @click="removeItem(idx)">删</el-button>
    </div>
    <el-button size="small" @click="addItem">增加一行</el-button>

    <div class="hr"></div>
    <div class="sec-t">条款（留空则按客户语种自动带出标准条款）</div>
    <div class="field">
      <label>付款方式</label>
      <el-input v-model="form.payment" placeholder="30% T/T in advance, balance before shipment." />
    </div>
    <div class="f2">
      <div class="field">
        <label>交货期</label>
        <el-input v-model="form.delivery" placeholder="25 days after receipt of the deposit" />
      </div>
      <div class="field">
        <label>备注</label>
        <el-input v-model="form.notes" placeholder="MOQ / 包装 / 认证 / 汇率说明" />
      </div>
    </div>
    <div class="note">
      报价单语言按<b>客户国家 / 会话语种</b>自动推断（巴西→葡萄牙语、德国→德语、海湾→阿拉伯语），
      打印前还能在预览里手动切换。条款正文用你填的原文，不会被机器翻译改动。
    </div>
  </BaseModal>
</template>
