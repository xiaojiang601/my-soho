<script setup>
/**
 * 多渠道收件箱：左会话列表 / 中消息流 + 输入区 / 右客户与翻译信息。
 * 收发、翻译、模板等动作都在这里编排，子组件只负责一块界面。
 */
import { computed, onMounted, ref } from 'vue';
import ConversationList from '../components/inbox/ConversationList.vue';
import MessageThread from '../components/inbox/MessageThread.vue';
import ComposerBar from '../components/inbox/ComposerBar.vue';
import InboxSidePanel from '../components/inbox/InboxSidePanel.vue';
import TemplateModal from '../components/inbox/TemplateModal.vue';
import {
  store, loadInbox, openConversation, sendMessage, translateMessage, retranslateMissing,
} from '../stores/app.js';
import { toast } from '../utils/dialog.js';
import { langLabel, initials } from '../utils/format.js';
import { CHANNEL_META } from '../utils/constants.js';
import { tagType } from '../utils/status.js';

const showTemplate = ref(false);
const fixing = ref(false);
const threadRef = ref(null);
/** 右侧客户信息栏默认展开，由会话头尾部的按钮切换 */
const sideOpen = ref(true);

const active = computed(() => store.inbox.find((c) => c.id === store.activeConvId) || store.conv);
const cfg = computed(() => store.state?.settings?.channels || {});

const channelConfigured = computed(() => {
  const ch = active.value?.channel;
  if (ch === 'whatsapp') return !!cfg.value.whatsapp?.configured;
  if (ch === 'messenger') return !!cfg.value.messenger?.configured;
  return true;
});

const peerLangLabel = computed(() => langLabel(active.value?.peerLang) || 'English');
const linkedCustomer = computed(() => store.state.customers.find((c) => c.id === active.value?.customerId) || null);
const waTemplates = computed(() => cfg.value.whatsapp?.templates || []);
const sellerName = computed(() => store.state?.settings?.seller?.name || '');

/** 缺译文的入站消息条数（补译按钮的角标） */
const missingCount = computed(() => store.thread.filter((m) => m.dir === 'in' && (!m.translation || m.translation.mocked)).length);

async function select(id) {
  await openConversation(id);
}
function scrollBottom() { threadRef.value?.scrollBottom(); }

/** 交给 ComposerBar 调用：返回结果，由父层决定提示与后续动作 */
async function submitMessage(text, target) {
  return sendMessage(text, target);
}

function onSent(r) {
  if (r.delivered) toast(r.message?.translation ? `已译成${r.targetLabel}并发出` : '已发送', 'ok');
  else if (r.needTemplate) {
    showTemplate.value = true;      // 超出 24 小时窗口：普通文本必失败，引导用模板
    toast('已超过 24 小时窗口，改用模板消息才能发出去（已为你打开模板）', 'error');
  } else {
    toast('已存为草稿：' + (r.error || '渠道未配置'), 'error');
  }
  scrollBottom();
}
const onSendError = (e) => toast(e.message || String(e), 'error');

async function doTranslate(m) {
  try {
    const r = await translateMessage(m.id);
    if (r.note) toast(r.note, 'info');
  } catch (e) { toast(e.message, 'error'); }
}

async function fixMissing() {
  fixing.value = true;
  try {
    const r = await retranslateMissing();
    toast(r.done ? `已补译 ${r.done} 条` : '没有需要补译的消息', r.done ? 'ok' : 'info');
    scrollBottom();
  } catch (e) { toast(e.message, 'error'); } finally { fixing.value = false; }
}

const onSimulated = () => scrollBottom();
const onTemplateSent = (r) => { if (r?.delivered) scrollBottom(); };

onMounted(async () => {
  await loadInbox();
  if (!store.activeConvId && store.inbox.length) await select(store.inbox[0].id);
  else if (store.activeConvId) await select(store.activeConvId);
});
</script>

<template>
  <div class="inbox">
    <ConversationList
      :conversations="store.inbox" :active-id="store.activeConvId"
      @select="select" @simulated="onSimulated"
    />

    <div class="thread">
      <template v-if="active">
        <div class="thread-hd">
          <div class="av">{{ initials(active.name || active.externalId) }}</div>
          <div style="flex:1;min-width:0">
            <div class="name">{{ active.name || active.externalId }}</div>
            <div class="tiny">
              {{ active.customerName || active.company || '未关联客户' }} · {{ CHANNEL_META[active.channel]?.label }} · {{ active.externalId }}
            </div>
          </div>
          <el-tag :type="tagType(channelConfigured ? 'b-green' : 'b-gray')">
            {{ channelConfigured ? '渠道已配置' : '渠道未配置' }}
          </el-tag>
          <el-button
            v-if="active.channel === 'whatsapp'" type="primary" size="small"
            style="white-space:nowrap" @click="showTemplate = true"
          >模板开场</el-button>
          <el-button
            class="side-toggle" size="small"
            :title="sideOpen ? '收起客户信息' : '展开客户信息'"
            :aria-label="sideOpen ? '收起客户信息' : '展开客户信息'"
            @click="sideOpen = !sideOpen"
          >{{ sideOpen ? '›' : '‹' }}</el-button>
        </div>

        <MessageThread
          ref="threadRef" :messages="store.thread"
          :missing-count="missingCount" :fixing="fixing"
          @translate="doTranslate" @fix="fixMissing"
        />

        <ComposerBar
          :conv-id="active.id" :peer-lang-label="peerLangLabel"
          :channel-configured="channelConfigured" :submit="submitMessage"
          @done="onSent" @error="onSendError"
        />
      </template>
      <div v-else class="empty" style="margin:auto"><b>选择一个会话</b>左侧列表里点开任意客户</div>
    </div>

    <InboxSidePanel v-if="active && sideOpen" :conversation="active" @linked="() => {}" />

    <TemplateModal
      v-if="showTemplate && active"
      :conv="active"
      :customer="linkedCustomer"
      :templates="waTemplates"
      :seller-name="sellerName"
      :configured="channelConfigured"
      @close="showTemplate = false"
      @sent="onTemplateSent"
    />
  </div>
</template>

<style scoped>
.side-toggle{width:28px;min-width:28px;padding:0;font-size:15px;line-height:1;color:var(--mut)}
</style>
