<script setup>
/** 记跟进：写一条沟通记录，可同时更新下次跟进日与阶段 */
import { ref } from 'vue';
import BaseModal from '../common/BaseModal.vue';
import { addFollowLog } from '../../api/customers.js';
import { loadState, loadDashboard } from '../../stores/app.js';
import { toast } from '../../utils/dialog.js';
import { STAGES } from '../../utils/constants.js';
import { todayStr, addDays, localClock, bestSendBJ } from '../../utils/date.js';
import { countryLabel } from '../../utils/geo.js';

const props = defineProps({ customer: { type: Object, required: true } });
const emit = defineEmits(['close', 'saved']);

const form = ref({
  text: '',
  date: todayStr(),
  next: addDays(todayStr(), 7),
  stage: props.customer.stage,
});

async function save() {
  if (!form.value.text.trim()) return toast('请填写沟通内容', 'error');
  try {
    await addFollowLog(props.customer.id, form.value);
    await Promise.all([loadState(), loadDashboard()]);
    toast('已记录，下次跟进 ' + form.value.next, 'ok');
    emit('saved');
    emit('close');
  } catch (e) { toast(e.message, 'error'); }
}
</script>

<template>
  <BaseModal :title="'记录跟进 · ' + (customer.name || customer.company || '')" ok-text="保存跟进" @close="emit('close')" @ok="save">
    <div class="tiny" style="margin-bottom:10px">
      {{ customer.name }} · {{ countryLabel(customer.country) }} 当地 {{ localClock(customer.tz) }} · 建议北京时间
      {{ bestSendBJ(customer.tz) }} 发送
    </div>
    <div class="field">
      <label>本次沟通内容</label>
      <el-input v-model="form.text" type="textarea" :rows="4" placeholder="例如：已发送 CE 证书与工厂视频，客户确认技术参数，要求下周给最终价。" />
    </div>
    <div class="f2">
      <div class="field">
        <label>跟进日期</label>
        <el-date-picker v-model="form.date" type="date" value-format="YYYY-MM-DD" :clearable="false" placeholder="选择日期" />
      </div>
      <div class="field">
        <label>下次跟进日</label>
        <el-date-picker v-model="form.next" type="date" value-format="YYYY-MM-DD" :clearable="false" placeholder="选择日期" />
      </div>
    </div>
    <div class="field">
      <label>同时更新阶段</label>
      <el-select v-model="form.stage">
        <el-option v-for="s in STAGES" :key="s" :label="s" :value="s" />
      </el-select>
    </div>
  </BaseModal>
</template>
