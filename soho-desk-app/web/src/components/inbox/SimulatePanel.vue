<script setup>
/** 模拟入站：没有公网 Webhook 时，直接注入一条消息做联调 */
import { ref } from 'vue';
import { simulateInbound } from '../../stores/app.js';
import { toast } from '../../utils/dialog.js';

const emit = defineEmits(['done']);

const form = ref({ channel: 'whatsapp', externalId: '', name: '', text: '' });

async function run() {
  if (!form.value.text.trim()) return toast('请填写消息内容', 'error');
  try {
    await simulateInbound({ ...form.value, name: form.value.name || '测试客户' });
    form.value.text = '';
    toast('已注入一条入站消息', 'ok');
    emit('done');
  } catch (e) { toast(e.message, 'error'); }
}
</script>

<template>
  <div class="sim-panel">
    <div class="tiny" style="margin-bottom:6px">不接 Webhook 也能测：直接注入一条入站消息。</div>
    <el-select v-model="form.channel" style="width:100%;margin-bottom:6px">
      <el-option label="WhatsApp" value="whatsapp" />
      <el-option label="Messenger" value="messenger" />
    </el-select>
    <el-input v-model="form.externalId" placeholder="号码 / PSID（可留空）" style="margin-bottom:6px" />
    <el-input v-model="form.name" placeholder="对方名称" style="margin-bottom:6px" />
    <el-input v-model="form.text" type="textarea" :rows="2" placeholder="对方说的话（任意语言，会自动译成中文）" style="margin-bottom:6px" />
    <el-button type="primary" size="small" style="width:100%" @click="run">注入</el-button>
  </div>
</template>
