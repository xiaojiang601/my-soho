<script setup>
/** 会话列表：搜索 + 渠道筛选 + 模拟入站入口 */
import { computed, ref } from 'vue';
import PersonalWA from './PersonalWA.vue';
import SimulatePanel from './SimulatePanel.vue';
import { CHANNEL_META } from '../../utils/constants.js';
import { fmtTime } from '../../utils/date.js';

const props = defineProps({
  conversations: { type: Array, default: () => [] },
  activeId: { type: String, default: '' },
});
const emit = defineEmits(['select', 'simulated','wa-status']);

const kw = ref('');
const chFilter = ref('全部');
const showSim = ref(false);

/** 公司名以服务端推导的 customerName 为准，会话上的 company 只是历史快照 */
const custName = (c) => c.customerName || c.company || '';

const shown = computed(() => props.conversations.filter((c) => {
  if (chFilter.value !== '全部' && c.channel !== chFilter.value) return false;
  if (!kw.value.trim()) return true;
  const k = kw.value.toLowerCase();
  return `${c.name} ${custName(c)} ${c.externalId}`.toLowerCase().includes(k);
}));
</script>

<template>
  <div class="conv-list">
    <div class="hd">
      <PersonalWA @selected="id=>{chFilter='全部';kw='';emit('select',id)}" @status="s=>emit('wa-status',s)"/>
      <el-button size="small" @click="showSim = !showSim">模拟入站</el-button>
    </div>
    <div class="conv-filter">
      <el-input v-model="kw" placeholder="搜索客户 / 号码" clearable class="cf-input" />
      <el-select v-model="chFilter" class="cf-select">
        <el-option label="全部" value="全部" />
        <el-option label="WhatsApp Cloud" value="whatsapp" />
        <el-option label="WhatsApp 扫码" value="waweb" />
        <el-option label="Messenger" value="messenger" />
      </el-select>
    </div>
    <SimulatePanel v-if="showSim" @done="emit('simulated')" />

    <button
      v-for="c in shown" :key="c.id" class="conv" :class="{ active: c.id === activeId }"
      @click="emit('select', c.id)"
    >
      <div class="top">
        <span class="ch" :class="CHANNEL_META[c.channel]?.cls">{{ CHANNEL_META[c.channel]?.short }}</span>
        <span class="who-name">{{ c.name || c.externalId }}</span>
        <span v-if="c.unread" class="unread-dot">{{ c.unread }}</span>
      </div>
      <div class="prev">{{ c.lastDir === 'out' ? '我方：' : '' }}{{ c.lastText }}</div>
      <div class="meta">
        <span>{{ fmtTime(c.lastAt) }}</span>
        <span v-if="custName(c)">· {{ custName(c) }}</span>
      </div>
    </button>
    <div v-if="!shown.length" class="empty"><b>暂无会话</b>渠道消息到达后会自动出现在这里</div>
  </div>
</template>

<style scoped>
/* 搜索框 + 渠道筛选放在同一行，避免占用会话列表的纵向空间 */
.conv-filter{ display:flex; align-items:center; gap:6px }
.cf-input{ flex:1 1 auto; min-width:0 }
.cf-select{ flex:0 0 108px; width:108px }
</style>
