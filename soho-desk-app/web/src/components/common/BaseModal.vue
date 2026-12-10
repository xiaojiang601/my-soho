<script setup>
import { onMounted, onBeforeUnmount } from 'vue';

const props = defineProps({
  title: { type: String, default: '' },
  wide: { type: Boolean, default: false },
  okText: { type: String, default: '保存' },
  hideFooter: { type: Boolean, default: false },
});
const emit = defineEmits(['close', 'ok']);

function onKey(e) { if (e.key === 'Escape') emit('close'); }
onMounted(() => document.addEventListener('keydown', onKey));
onBeforeUnmount(() => document.removeEventListener('keydown', onKey));
</script>

<template>
  <div class="mask" @mousedown.self="$emit('close')">
    <div class="dlg" :class="{ wide }">
      <div class="dlg-hd">
        <h3>{{ title }}</h3>
        <button class="x" @click="$emit('close')">×</button>
      </div>
      <div class="dlg-bd"><slot /></div>
      <div v-if="!hideFooter" class="dlg-ft">
        <slot name="footer">
          <el-button @click="$emit('close')">取消</el-button>
          <el-button type="primary" @click="$emit('ok')">{{ okText }}</el-button>
        </slot>
      </div>
    </div>
  </div>
</template>
