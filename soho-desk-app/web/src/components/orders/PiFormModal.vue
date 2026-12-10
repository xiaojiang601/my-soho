<script setup>
/** 新建 / 编辑 PI：表头 + 明细行，合计实时计算 */
import { computed, ref } from 'vue';
import BaseModal from '../common/BaseModal.vue';
import { createPi, updatePi } from '../../api/pis.js';
import { loadState, loadDashboard, store } from '../../stores/app.js';
import { toast } from '../../utils/dialog.js';
import { CURS, INCOTERMS, ORDERS, LANG_ORDER } from '../../utils/constants.js';
import { todayStr, addDays } from '../../utils/date.js';
import { money, langLabelCn } from '../../utils/format.js';
import { countryLabel } from '../../utils/geo.js';

const props = defineProps({ pi: { type: Object, default: null } });
const emit = defineEmits(['close', 'saved']);

const editing = computed(() => !!props.pi);
const blankItem = () => ({ d: '', q: 1, u: 0 });

function initialForm() {
  if (props.pi) return { ...props.pi, lang: props.pi.lang || '', items: (props.pi.items || []).map((i) => ({ ...i })) };
  const seq = String(store.state.pis.length + 1).padStart(2, '0');
  return {
    custId: store.state.customers[0]?.id || '', no: `PI-${todayStr().replace(/-/g, '')}-${seq}`,
    date: todayStr(), lang: '', cur: 'USD', incoterm: 'FOB', deposit: 30, ship: addDays(todayStr(), 25),
    order: '待确认', notes: '', items: [blankItem()],
  };
}

const langOpts = LANG_ORDER.map((c) => ({ code: c, label: langLabelCn(c) || c }));

const form = ref(initialForm());
const formTotal = computed(() => form.value.items.reduce((s, i) => s + (Number(i.q) || 0) * (Number(i.u) || 0), 0));

function addItem() { form.value.items.push(blankItem()); }
function removeItem(idx) {
  if (form.value.items.length <= 1) return toast('至少保留一行', 'error');
  form.value.items.splice(idx, 1);
}

async function save() {
  const items = form.value.items.filter((i) => i.d || Number(i.q) || Number(i.u));
  if (!items.length) return toast('至少填写一行明细', 'error');
  try {
    if (editing.value) await updatePi(props.pi.id, { ...form.value, items });
    else await createPi({ ...form.value, items });
    await Promise.all([loadState(), loadDashboard()]);
    toast(editing.value ? 'PI 已更新' : 'PI 已创建', 'ok');
    emit('saved');
    emit('close');
  } catch (e) { toast(e.message, 'error'); }
}
</script>

<template>
  <BaseModal
    :title="editing ? '编辑 PI · ' + pi.no : '新建 PI'"
    wide @close="emit('close')" @ok="save"
  >
    <div class="f2">
      <div class="field">
        <label>客户</label>
        <el-select v-model="form.custId" filterable>
          <el-option v-for="c in store.state.customers" :key="c.id" :label="(c.name || c.company) + ' · ' + countryLabel(c.country)" :value="c.id" />
        </el-select>
      </div>
      <div class="field"><label>PI 号</label><el-input v-model="form.no" /></div>
    </div>
    <div class="f3">
      <div class="field">
        <label>日期</label>
        <el-date-picker v-model="form.date" type="date" value-format="YYYY-MM-DD" :clearable="false" />
      </div>
      <div class="field">
        <label>币种</label>
        <el-select v-model="form.cur">
          <el-option v-for="c in CURS" :key="c" :label="c" :value="c" />
        </el-select>
      </div>
      <div class="field">
        <label>贸易术语</label>
        <el-select v-model="form.incoterm">
          <el-option v-for="i in INCOTERMS" :key="i" :label="i" :value="i" />
        </el-select>
      </div>
    </div>
    <div class="f3">
      <div class="field">
        <label>定金比例 %</label>
        <el-input-number v-model="form.deposit" :controls="false" :min="0" :max="100" :step="5" :value-on-clear="0" />
      </div>
      <div class="field">
        <label>交期</label>
        <el-date-picker v-model="form.ship" type="date" value-format="YYYY-MM-DD" :clearable="false" />
      </div>
      <div class="field">
        <label>订单状态</label>
        <el-select v-model="form.order">
          <el-option v-for="o in ORDERS" :key="o" :label="o" :value="o" />
        </el-select>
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
    <div class="tot">合计 <b>{{ money(formTotal, form.cur) }}</b><span>{{ form.cur }}</span></div>
    <div class="f2" style="margin-top:10px">
      <div class="field">
        <label>单据语种（PDF 抬头与栏目名）</label>
        <el-select v-model="form.lang" placeholder="自动（按客户）">
          <el-option label="自动（按客户）" value="" />
          <el-option v-for="l in langOpts" :key="l.code" :label="l.label" :value="l.code" />
        </el-select>
      </div>
      <div class="field">
        <label>备注（包装 / 唛头 / 单据要求）</label>
        <el-input v-model="form.notes" />
      </div>
    </div>
  </BaseModal>
</template>
