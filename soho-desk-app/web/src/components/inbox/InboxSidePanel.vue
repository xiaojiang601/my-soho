<script setup>
/**
 * 会话右侧信息栏：关联客户档案（与新建客户同一套字段）、该客户的 PI、翻译配置、渠道状态。
 * 客户字段统一交给 KvList 渲染，跳转客户跟进通过 router 的一次性 focus 参数完成。
 */
import { computed } from 'vue';
import KvList from '../common/KvList.vue';
import { store, linkCustomer } from '../../stores/app.js';
import { toast } from '../../utils/dialog.js';
import { navigate } from '../../router/nav.js';
import { money, langLabel } from '../../utils/format.js';
import { piTotal, payStatus } from '../../utils/trade.js';
import { TZ_LIST } from '../../utils/constants.js';
import { localClock, inContactWindow } from '../../utils/date.js';
import { stageClass, followDue, toneOf } from '../../utils/status.js';

const props = defineProps({
  conversation: { type: Object, required: true },
});
const emit = defineEmits(['linked']);

const cfg = computed(() => store.state.settings.channels || {});
const translate = computed(() => store.state.settings.translate);

const linkedCustomer = computed(() => store.state.customers.find((c) => c.id === props.conversation.customerId) || null);
const customerPis = computed(() => store.state.pis.filter((p) => p.custId === props.conversation.customerId));
const peerLangLabel = computed(() => langLabel(props.conversation.peerLang) || 'English');

const tzLabel = (tz) => TZ_LIST.find(([v]) => String(v) === String(tz))?.[1] || (tz === undefined ? '' : `UTC${tz >= 0 ? '+' : ''}${tz}`);

/** 客户档案：字段与「新建客户」弹窗一一对应，另补一个由时区推出来的当地时刻 */
const customerFields = computed(() => {
  const c = linkedCustomer.value;
  if (!c) return [];
  const due = followDue(c.next, { withDate: true });
  const hasTz = typeof c.tz === 'number';
  const open = hasTz && inContactWindow(c.tz);
  return [
    { label: '公司全称', value: c.company },
    { label: '联系人', value: c.name },
    { label: '国家', value: c.country },
    { label: '城市', value: c.city },
    { label: '时区', value: tzLabel(c.tz) },
    { label: '当地时刻', value: hasTz ? `${localClock(c.tz)}${open ? ' · 可联络' : ''}` : '', tone: open ? 'ok' : '' },
    { label: '邮箱', value: c.email },
    { label: '手机', value: c.phone },
    { label: '阶段', value: c.stage, tone: toneOf(stageClass(c.stage)) },
    { label: '下次跟进', value: due.text, tone: toneOf(due.cls) },
    { label: '归属人', value: c.owner },
    { label: '需求备注', value: c.notes },
  ];
});

async function onLink(id) {
  try {
    await linkCustomer(id);
    toast('已关联客户', 'ok');
    emit('linked');
  } catch (err) { toast(err.message, 'error'); }
}

/** 一键跳到客户跟进：列表按这家客户筛出来，并直接打开它的跟进轨迹 */
function openInCrm() {
  const c = linkedCustomer.value;
  if (!c) return;
  navigate('crm', { focus: { customerId: c.id, openTimeline: true } });
}
</script>

<template>
  <aside class="side-note">
    <div class="sec-t">关联客户</div>
    <el-select :model-value="conversation.customerId || ''" placeholder="未关联" style="width:100%" @change="onLink">
      <el-option label="未关联" value="" />
      <el-option v-for="c in store.state.customers" :key="c.id" :label="c.company" :value="c.id" />
    </el-select>

    <template v-if="linkedCustomer">
      <div class="cust-kv">
        <KvList :items="customerFields" :label-width="60" />
      </div>
      <el-button class="cust-jump" size="small" type="primary" plain @click="openInCrm">
        在客户跟进中查看 →
      </el-button>
    </template>
    <div v-else class="tiny" style="margin-top:8px">
      还没关联客户。选中一个客户后会显示完整档案与下次跟进状态。
    </div>

    <div class="hr"></div>
    <div class="sec-t">该客户的 PI</div>
    <div v-if="!customerPis.length" class="tiny">暂无 PI</div>
    <div v-for="p in customerPis" :key="p.id" style="padding:6px 0;border-bottom:1px dashed var(--bd2)">
      <div class="mini num">{{ p.no }}</div>
      <div class="tiny">{{ money(piTotal(p), p.cur) }} · {{ payStatus(p) }}</div>
    </div>

    <div class="hr"></div>
    <div class="sec-t">翻译</div>
    <div class="tiny">
      当前：<b>{{ translate.label }}</b><br>
      <span v-if="!translate.configured" style="color:var(--warn)">
        未配置 Key，译文只做链路占位，我方消息也不会真的译出去。去「设置」填入 LLM 或 DeepL Key 后即为真实翻译。
      </span>
      <span v-else>
        收：自动识别语种 → <b>{{ langLabel(translate.target) || '中文' }}</b><br>
        发：默认译成 <b>{{ peerLangLabel }}</b>（对方语种，可切换）
      </span>
    </div>

    <div class="hr"></div>
    <div class="sec-t">渠道状态</div>
    <div class="tiny" style="line-height:1.9">
      WhatsApp：<b :style="{ color: cfg.whatsapp?.configured ? 'var(--ok)' : 'var(--mut)' }">{{ cfg.whatsapp?.configured ? '已配置' : '未配置' }}</b><br>
      Messenger：<b :style="{ color: cfg.messenger?.configured ? 'var(--ok)' : 'var(--mut)' }">{{ cfg.messenger?.configured ? '已配置' : '未配置' }}</b><br>
      收消息需公网 Webhook 地址。
    </div>
  </aside>
</template>

<style scoped>
.cust-kv{margin-top:8px;padding-top:6px;border-top:1px solid var(--bd2)}
.cust-jump{width:100%;margin-top:9px}
</style>
