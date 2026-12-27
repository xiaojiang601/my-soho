<script setup>
/**
 * 模拟入站：没有公网 Webhook 时，直接注入一条消息做联调。
 * 支持文本以外的类型（图片/语音/文件/位置/名片/贴纸…），
 * 这样不接真实渠道也能验收前端渲染与翻译链路。
 */
import { computed, ref } from 'vue';
import { simulateInbound } from '../../stores/app.js';
import { toast } from '../../utils/dialog.js';

const emit = defineEmits(['done']);

const KINDS = [
  { value: 'text', label: '文本' },
  { value: 'image', label: '图片' },
  { value: 'video', label: '视频' },
  { value: 'audio', label: '语音' },
  { value: 'document', label: '文件' },
  { value: 'sticker', label: '贴纸' },
  { value: 'location', label: '位置' },
  { value: 'contact', label: '名片' },
  { value: 'button', label: '按钮回复' },
  { value: 'interactive', label: '菜单选择' },
];

const form = ref({
  channel: 'whatsapp', externalId: '', name: '', kind: 'text', text: '',
  lat: '31.2304', lng: '121.4737', locName: '', phone: '', org: '',
  data: '', fileName: '',
});
const busy = ref(false);

const isText = computed(() => ['text', 'button', 'interactive'].includes(form.value.kind));
const isPlace = computed(() => form.value.kind === 'location');
const isContact = computed(() => form.value.kind === 'contact');
const isMedia = computed(() => ['image', 'audio', 'document', 'video', 'sticker'].includes(form.value.kind));

function onFile(e) {
  const f = e.target.files?.[0];
  e.target.value = '';
  if (!f) return;
  const reader = new FileReader();
  reader.onload = () => {
    form.value.data = String(reader.result || '');
    form.value.fileName = f.name;
    // 选了文件就顺手切到对应类型，省一步手动选择
    const ext = (f.name.match(/\.[a-z0-9]+$/i)?.[0] || '').toLowerCase();
    if (['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext) && form.value.kind === 'text') form.value.kind = 'image';
    else if (['.mp3', '.ogg', '.opus', '.m4a', '.wav', '.aac'].includes(ext) && form.value.kind === 'text') form.value.kind = 'audio';
    else if (['.mp4', '.3gp', '.mov'].includes(ext) && form.value.kind === 'text') form.value.kind = 'video';
    else if (form.value.kind === 'text') form.value.kind = 'document';
  };
  reader.readAsDataURL(f);
}

async function run() {
  const f = form.value;
  if (isText.value && !f.text.trim()) return toast('请填写消息内容', 'error');
  if (isMedia.value && !f.data) return toast('请先选择一个文件', 'error');
  if (isPlace.value && (!f.lat || !f.lng)) return toast('请填写经纬度', 'error');

  busy.value = true;
  try {
    const payload = {
      channel: f.channel,
      externalId: f.externalId,
      name: f.name || '测试客户',
      kind: f.kind,
      text: f.text,
      caption: isMedia.value ? f.text : '',
      data: isMedia.value ? f.data : '',
      fileName: f.fileName,
      lat: f.lat, lng: f.lng, locName: f.locName,
      phone: f.phone, org: f.org,
    };
    await simulateInbound(payload);
    f.text = '';
    toast('已注入一条入站消息', 'ok');
    emit('done');
  } catch (e) { toast(e.message, 'error'); } finally { busy.value = false; }
}
</script>

<template>
  <div class="sim-panel">
    <div class="tiny" style="margin-bottom:6px">不接 Webhook 也能测：直接注入一条入站消息（支持多种类型）。</div>
    <el-select v-model="form.channel" style="width:100%;margin-bottom:6px">
      <el-option label="WhatsApp" value="whatsapp" />
      <el-option label="Messenger" value="messenger" />
    </el-select>
    <el-select v-model="form.kind" style="width:100%;margin-bottom:6px">
      <el-option v-for="k in KINDS" :key="k.value" :label="`类型：${k.label}`" :value="k.value" />
    </el-select>
    <el-input v-model="form.externalId" placeholder="号码 / PSID（可留空）" style="margin-bottom:6px" />
    <el-input v-model="form.name" placeholder="对方名称" style="margin-bottom:6px" />

    <template v-if="isMedia">
      <input type="file" class="sim-file" @change="onFile" />
      <div v-if="form.fileName" class="tiny" style="margin-bottom:6px">已选：{{ form.fileName }}</div>
    </template>

    <template v-if="isPlace">
      <el-input v-model="form.locName" placeholder="地点名称（如 Port of Santos）" style="margin-bottom:6px" />
      <div style="display:flex;gap:6px;margin-bottom:6px">
        <el-input v-model="form.lat" placeholder="纬度" />
        <el-input v-model="form.lng" placeholder="经度" />
      </div>
    </template>

    <template v-if="isContact">
      <el-input v-model="form.phone" placeholder="电话" style="margin-bottom:6px" />
      <el-input v-model="form.org" placeholder="公司" style="margin-bottom:6px" />
    </template>

    <el-input
      v-model="form.text" type="textarea" :rows="2"
      :placeholder="isMedia ? '附言 / 说明（可留空）' : isContact ? '联系人姓名' : '对方说的话（任意语言，会自动译成中文）'"
      style="margin-bottom:6px"
    />
    <el-button type="primary" size="small" :loading="busy" style="width:100%" @click="run">注入</el-button>
  </div>
</template>

<style scoped>
.sim-file{ width:100%; font-size:12px; margin-bottom:6px; color:var(--mut) }
.sim-file::file-selector-button{ font-size:12px; padding:4px 10px; border-radius:6px;
  border:1px solid var(--bd); background:var(--card); cursor:pointer; margin-right:8px }
</style>
