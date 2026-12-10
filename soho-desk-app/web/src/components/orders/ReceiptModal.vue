<script setup>
/** 登记收款：金额 + 到账日，支持「填定金 / 填尾款」快捷值 */
import { ref } from 'vue';
import BaseModal from '../common/BaseModal.vue';
import { addReceipt } from '../../api/pis.js';
import { loadState, loadDashboard } from '../../stores/app.js';
import { toast } from '../../utils/dialog.js';
import { nowStamp } from '../../utils/date.js';
import { money, fmtNum } from '../../utils/format.js';
import { piTotal, piPaid } from '../../utils/trade.js';

const props = defineProps({ pi: { type: Object, required: true } });
const emit = defineEmits(['close', 'saved']);

const gap = () => piTotal(props.pi) - piPaid(props.pi);
const form = ref({ a: Math.max(0, Number(gap().toFixed(2))), d: nowStamp() });

const fillDeposit = () => { form.value.a = Number((piTotal(props.pi) * (props.pi.deposit || 0) / 100).toFixed(2)); };
const fillRest = () => { form.value.a = Number(gap().toFixed(2)); };

async function save() {
  if (!(Number(form.value.a) > 0)) return toast('收款金额需大于 0', 'error');
  try {
    const r = await addReceipt(props.pi.id, form.value);
    await Promise.all([loadState(), loadDashboard()]);
    toast(r.over > 0.005 ? `已登记，注意溢收 ${money(r.over, props.pi.cur)}` : `已登记，当前「${r.status}」`, 'ok');
    emit('saved');
    emit('close');
  } catch (e) { toast(e.message, 'error'); }
}
</script>

<template>
  <BaseModal :title="'登记收款 · ' + pi.no" ok-text="确认到账" @close="emit('close')" @ok="save">
    <div class="note" style="margin-bottom:12px">
      合同金额 <b>{{ money(piTotal(pi), pi.cur) }}</b> ·
      已收 <b>{{ money(piPaid(pi), pi.cur) }}</b> ·
      未收 <b>{{ money(piTotal(pi) - piPaid(pi), pi.cur) }}</b>
      （定金比例 {{ pi.deposit }}%）
      <div v-if="piTotal(pi) - piPaid(pi) <= 0.005" style="margin-top:6px;color:var(--dan)">
        <b>该 PI 已付清</b>，继续登记将记为溢收（客户多付，需与财务核对）。
      </div>
    </div>
    <div class="f2">
      <div class="field">
        <label>本次收款金额（{{ pi.cur }}）</label>
        <el-input-number v-model="form.a" :controls="false" :min="0" :step="0.01" :precision="2" :value-on-clear="0" />
      </div>
      <div class="field">
        <label>到账时间</label>
        <el-date-picker v-model="form.d" type="datetime" value-format="YYYY-MM-DD HH:mm:ss" :clearable="false" />
      </div>
    </div>
    <div class="tiny">
      快捷：
      <el-button size="small" @click="fillDeposit">填定金 {{ pi.deposit }}%</el-button>
      <el-button size="small" @click="fillRest">填剩余尾款</el-button>
      <span class="tiny" style="margin-left:8px">当前未收 {{ fmtNum(gap()) }}</span>
    </div>
  </BaseModal>
</template>
