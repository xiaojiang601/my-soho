<script setup>
/** 客户建档 / 编辑弹窗：保存、删除都在组件内完成，父组件只关心「关掉」和「刷新」 */
import { computed, ref } from 'vue';
import BaseModal from '../common/BaseModal.vue';
import { createCustomer, updateCustomer, deleteCustomer } from '../../api/customers.js';
import { loadState, loadDashboard, store } from '../../stores/app.js';
import { toast, confirmDelete } from '../../utils/dialog.js';
import { STAGES, TZ_LIST } from '../../utils/constants.js';
import { COUNTRIES, citiesOf } from '../../utils/geo.js';
import { todayStr, addDays } from '../../utils/date.js';

const props = defineProps({
  customer: { type: Object, default: null },
});
const emit = defineEmits(['close', 'saved']);

const editing = computed(() => !!props.customer);
const blank = () => ({
  company: '', name: '', country: '', city: '', tz: -5, email: '', phone: '',
  stage: '意向', next: addDays(todayStr(), 7), owner: store.state.owner, notes: '',
  level: 'B', cadenceDays: 0, tags: [],
  doc: { consignee: '', notify: '', marks: '', hsCode: '', payment: '', port: '' },
});

const form = ref({
  ...blank(),
  ...(props.customer || {}),
  tz: props.customer?.tz ?? -5,
  // 老客户没有 doc 字段时给默认值，避免 v-model 绑到 undefined
  doc: { ...blank().doc, ...(props.customer?.doc || {}) },
});

const LEVELS = ['A', 'B', 'C'];

/** 国家 / 城市只从字典选；老数据里的非字典值补成临时选项，避免编辑时显示空白或丢值 */
const countryOptions = computed(() => {
  const v = form.value.country;
  if (!v || COUNTRIES.some((o) => o.value === v)) return COUNTRIES;
  return [{ value: v, label: `${v}（历史数据）` }, ...COUNTRIES];
});
const cityOptions = computed(() => {
  const list = citiesOf(form.value.country);
  const v = form.value.city;
  if (!v || list.some((o) => o.value === v)) return list;
  return [{ value: v, label: `${v}（历史数据）` }, ...list];
});
function onCountryChange() {
  form.value.city = '';
}

/** 节奏留空（0）表示跟随设置页的默认值，这里给出当前默认供参考 */
const stageCadence = computed(() => store.state.settings.cadence?.[form.value.stage]);

/** 标签是自由文本，用逗号/顿号分隔，回车或失焦时切成数组 */
const tagText = ref((props.customer?.tags || []).join('、'));
function syncTags() {
  form.value.tags = tagText.value.split(/[,，、\s]+/).map((s) => s.trim()).filter(Boolean);
}

async function save() {
  if (!form.value.company && !form.value.name) return toast('公司或联系人至少填一个', 'error');
  syncTags();
  const payload = {
    ...form.value,
    cadenceDays: Number(form.value.cadenceDays) || 0,
    doc: { ...blank().doc, ...(form.value.doc || {}) },
  };
  try {
    if (editing.value) await updateCustomer(props.customer.id, payload);
    else await createCustomer(payload);
    await Promise.all([loadState(), loadDashboard()]);
    toast(editing.value ? '客户已更新' : '客户已建档', 'ok');
    emit('saved');
    emit('close');
  } catch (e) { toast(e.message, 'error'); }
}

async function remove() {
  if (!(await confirmDelete(`删除客户「${props.customer.company}」？`, { detail: '该客户的历史 PI、收汇记录不会被删除。' }))) return;
  try {
    await deleteCustomer(props.customer.id);
    await loadState();
    toast('已删除', 'ok');
    emit('saved');
    emit('close');
  } catch (e) { toast(e.message, 'error'); }
}
</script>

<template>
  <BaseModal
    :title="editing ? '编辑客户 · ' + customer.company : '新建客户'"
    wide @close="emit('close')" @ok="save"
  >
    <div class="f2">
      <div class="field"><label>公司全称</label><el-input v-model="form.company" placeholder="Northline Supply Co." /></div>
      <div class="field"><label>联系人</label><el-input v-model="form.name" placeholder="Sarah Whitfield" /></div>
    </div>
    <div class="f3">
      <div class="field">
        <label>国家</label>
        <el-select v-model="form.country" filterable placeholder="选择国家" @change="onCountryChange">
          <el-option v-for="o in countryOptions" :key="o.value" :label="o.label" :value="o.value" />
        </el-select>
      </div>
      <div class="field">
        <label>城市</label>
        <el-select v-model="form.city" filterable :disabled="!form.country" placeholder="先选国家，再选城市">
          <el-option v-for="o in cityOptions" :key="o.value" :label="o.label" :value="o.value" />
        </el-select>
      </div>
      <div class="field">
        <label>时区</label>
        <el-select v-model="form.tz" filterable>
          <el-option v-for="t in TZ_LIST" :key="t[0]" :label="t[1]" :value="t[0]" />
        </el-select>
      </div>
    </div>
    <div class="f2">
      <div class="field"><label>邮箱</label><el-input v-model="form.email" placeholder="name@company.com" /></div>
      <div class="field"><label>手机 / WhatsApp（含国家码）</label><el-input v-model="form.phone" placeholder="+1 312 555 0148" /></div>
    </div>
    <div class="f3">
      <div class="field">
        <label>阶段</label>
        <el-select v-model="form.stage">
          <el-option v-for="s in STAGES" :key="s" :label="s" :value="s" />
        </el-select>
      </div>
      <div class="field">
        <label>下次跟进日</label>
        <el-date-picker v-model="form.next" type="date" value-format="YYYY-MM-DD" :clearable="false" placeholder="选择日期" />
      </div>
      <div class="field">
        <label>归属人</label>
        <el-select v-model="form.owner">
          <el-option v-for="o in store.state.owners" :key="o" :label="o" :value="o" />
        </el-select>
      </div>
    </div>
    <div class="field">
      <label>需求与备注</label>
      <el-input v-model="form.notes" type="textarea" :rows="3" placeholder="采购品类、目标价、数量、认证要求、竞品信息…" />
    </div>

    <div class="hr"></div>
    <div class="sec-t">跟进设置</div>
    <div class="f3">
      <div class="field">
        <label>客户等级</label>
        <el-select v-model="form.level">
          <el-option v-for="l in LEVELS" :key="l" :label="l + ' 级'" :value="l" />
        </el-select>
      </div>
      <div class="field">
        <label>跟进节奏（天）</label>
        <el-input-number v-model="form.cadenceDays" :min="0" :max="365" :controls="false" />
      </div>
      <div class="field">
        <label>标签</label>
        <el-input v-model="tagText" placeholder="返单、价格敏感、大客户" @blur="syncTags" />
      </div>
    </div>
    <div class="tiny" style="margin:-4px 0 10px">
      跟进节奏填 <b>0</b> 表示跟随阶段默认值（「{{ form.stage }}」当前为
      {{ stageCadence ?? '—' }} 天）；填了具体天数就按你的来，待办中心以它为准。
    </div>

    <div class="hr"></div>
    <div class="sec-t">单证默认值（生成 CI / PL 时自动带入）</div>
    <div class="f2">
      <div class="field"><label>收货人 Consignee</label><el-input v-model="form.doc.consignee" placeholder="客户公司全称 + 地址" /></div>
      <div class="field"><label>通知方 Notify Party</label><el-input v-model="form.doc.notify" placeholder="通常同收货人；留空则用 Consignee" /></div>
    </div>
    <div class="f2">
      <div class="field"><label>目的港</label><el-input v-model="form.doc.port" placeholder="Santos, Brazil" /></div>
      <div class="field"><label>HS 编码</label><el-input v-model="form.doc.hsCode" placeholder="8413600090" /></div>
    </div>
    <div class="field"><label>唛头 Marks &amp; Nos.</label><el-input v-model="form.doc.marks" placeholder="ABC / SANTOS / C/NO. 1-25 / MADE IN CHINA" /></div>
    <div class="field"><label>付款条件</label><el-input v-model="form.doc.payment" placeholder="30% T/T in advance, balance before shipment" /></div>
    <template v-if="editing">
      <div class="hr"></div>
      <div class="sec-t">跟进记录</div>
      <div v-if="!customer.logs?.length" class="tiny">还没有跟进记录</div>
      <div v-for="(l, i) in [...(customer.logs || [])].reverse()" :key="i" class="logitem">
        <time>{{ l.d }}</time><div>{{ l.x }}</div>
      </div>
    </template>
    <template #footer>
      <el-button v-if="editing" type="danger" plain style="margin-right:auto" @click="remove">删除客户</el-button>
      <el-button @click="emit('close')">取消</el-button>
      <el-button type="primary" @click="save">保存</el-button>
    </template>
  </BaseModal>
</template>
