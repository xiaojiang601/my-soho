<script setup>
/**
 * 待办中心：五个来源的「该做的事」汇成一条流。
 *
 * 设计取向：
 *  - 每条都显示「为什么现在出现」，不做黑盒提醒
 *  - 每条都能一键跳到能处理它的地方，并且能就地把事做完（记跟进 / 打节点 / 回消息）
 *  - 「静音」按条生效，未来 N 小时不再出现；「暂时不用管」比「删除」更符合真实心理
 */
import { computed, onMounted, ref } from 'vue';
import { store, loadTodos, loadTodoBadge, loadState, requestNotifyPermission } from '../stores/app.js';
import { createTodo, doneTodo, deleteTodo, muteTodo } from '../api/todos.js';
import { navigate } from '../router/nav.js';
import { toast, confirmDelete } from '../utils/dialog.js';
import { money } from '../utils/format.js';
import FollowUpModal from '../components/customers/FollowUpModal.vue';

const loading = ref(false);
const flt = ref('all');
const showNew = ref(false);
const followTarget = ref(null);
const notifyState = ref(typeof Notification === 'undefined' ? 'unsupported' : Notification.permission);

/** 浏览器授权只是前提，真正的开关在设置里的 reminders（与后端 reminderCfg 同规则） */
const notifyEnabled = computed(() => {
  const r = store.state.settings?.reminders || {};
  return r.enabled !== false && r.desktop !== false;
});

const SOURCE_META = {
  follow: { label: '客户跟进', ic: '◎', cls: 'src-follow' },
  ship: { label: '订单交期', ic: '▤', cls: 'src-ship' },
  receipt: { label: '应收账款', ic: '¥', cls: 'src-receipt' },
  quote: { label: '报价到期', ic: '⇄', cls: 'src-quote' },
  reply: { label: '待回消息', ic: '▣', cls: 'src-reply' },
  manual: { label: '自建待办', ic: '✎', cls: 'src-manual' },
};

const LEVEL_META = {
  bad: { cls: 'b-red', text: '紧急' },
  warn: { cls: 'b-amber', text: '逼近' },
  info: { cls: 'b-gray', text: '建议' },
};

const items = computed(() => {
  const list = store.todos || [];
  if (flt.value === 'all') return list;
  if (['bad', 'warn', 'info'].includes(flt.value)) return list.filter((i) => i.level === flt.value);
  return list.filter((i) => i.source === flt.value);
});

const counts = computed(() => store.todoCounts || { bad: 0, warn: 0, info: 0, total: 0 });

/** 按来源统计，筛选条上显示 */
const srcCounts = computed(() => (store.todos || []).reduce((m, i) => {
  m[i.source] = (m[i.source] || 0) + 1;
  return m;
}, {}));

const FILTERS = computed(() => [
  { k: 'all', label: '全部', n: counts.value.total },
  { k: 'bad', label: '紧急', n: counts.value.bad },
  { k: 'warn', label: '逼近', n: counts.value.warn },
  { k: 'follow', label: '客户跟进', n: srcCounts.value.follow || 0 },
  { k: 'ship', label: '订单交期', n: srcCounts.value.ship || 0 },
  { k: 'receipt', label: '应收账款', n: srcCounts.value.receipt || 0 },
  { k: 'quote', label: '报价到期', n: srcCounts.value.quote || 0 },
  { k: 'reply', label: '待回消息', n: srcCounts.value.reply || 0 },
].filter((f) => f.k === 'all' || f.n > 0));

async function refresh() {
  loading.value = true;
  try { await loadTodos(); } catch (e) { toast(e.message, 'error'); }
  finally { loading.value = false; }
}

/** 处理：跳到对应页面，并把焦点带过去 */
function open(it) {
  if (it.source === 'follow' && it.customerId) {
    const c = store.state.customers.find((x) => x.id === it.customerId);
    if (c) { followTarget.value = c; return; }
  }
  if (it.link) navigate(it.link.route, { focus: it.link.focus });
}

function later(it) {
  muteTodo(it.key, 24)
    .then(() => { refresh(); toast('24 小时内不再提醒', 'ok'); })
    .catch((e) => toast(e.message, 'error'));
}

async function finishManual(it) {
  try {
    await doneTodo(it.id);
    await refresh();
    toast('已完成', 'ok');
  } catch (e) { toast(e.message, 'error'); }
}

async function removeManual(it) {
  if (!(await confirmDelete(`删除待办「${it.title}」？`))) return;
  try {
    await deleteTodo(it.id);
    await refresh();
  } catch (e) { toast(e.message, 'error'); }
}

async function onFollowSaved() {
  followTarget.value = null;
  await Promise.all([refresh(), loadState(), loadTodoBadge()]);
}

/* ---------- 新建手动待办 ---------- */
const draft = ref({ title: '', note: '', due: '', customerId: '' });

async function submitNew() {
  if (!draft.value.title.trim()) return toast('请填写待办内容', 'error');
  try {
    await createTodo(draft.value);
    showNew.value = false;
    draft.value = { title: '', note: '', due: '', customerId: '' };
    await refresh();
    toast('已加入待办', 'ok');
  } catch (e) { toast(e.message, 'error'); }
}

/* ---------- 通知权限 ---------- */
async function enableNotify() {
  const r = await requestNotifyPermission();
  notifyState.value = typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
  if (r === 'granted') {
    toast(notifyEnabled.value
      ? '桌面通知已开启：紧急待办会自动提醒'
      : '浏览器已允许通知，但设置里关闭了「紧急待办弹桌面通知」', notifyEnabled.value ? 'ok' : 'info');
  }
  else if (r === 'denied') toast('浏览器已拒绝通知权限，需在地址栏左侧站点设置里手动允许', 'error');
  else if (r === 'unsupported') toast('当前浏览器不支持桌面通知', 'error');
}

onMounted(() => { refresh(); });
</script>

<template>
  <div class="wrap">
    <div class="toolbar">
      <button
        v-for="f in FILTERS" :key="f.k"
        class="filter-chip" :class="{ on: flt === f.k }"
        type="button" @click="flt = f.k"
      >
        {{ f.label }}<span v-if="f.n" class="chip-n">{{ f.n }}</span>
      </button>
      <div class="sp"></div>
      <el-button v-if="notifyState !== 'granted'" size="small" @click="enableNotify">
        {{ notifyState === 'unsupported' ? '浏览器不支持通知' : '开启桌面通知' }}
      </el-button>
      <span v-else-if="notifyEnabled" class="tiny" style="color:var(--ok)">桌面通知已开启</span>
      <span v-else class="tiny" style="color:var(--mut)" title="到 设置 → 跟进节奏与提醒 中开启">桌面通知已在设置中关闭</span>
      <el-button type="primary" @click="showNew = true">＋ 新建待办</el-button>
    </div>

    <div class="card">
      <div class="hd">
        <h3>待办流</h3>
        <span class="hint">
          共 {{ items.length }} 条 · 按紧急程度排序 ·
          <b style="color:var(--dan)">{{ counts.bad }}</b> 条紧急
        </span>
      </div>

      <div v-if="loading && !items.length" class="empty">加载中…</div>

      <div v-else-if="!items.length" class="empty">
        <b>没有需要处理的事了</b>
        跟进、交期、收款、报价、消息都在安全区间
      </div>

      <div v-else class="todo-list">
        <div v-for="it in items" :key="it.key" class="todo-row" :class="'lv-' + it.level">
          <div class="todo-src" :class="SOURCE_META[it.source]?.cls" :title="SOURCE_META[it.source]?.label">
            {{ SOURCE_META[it.source]?.ic }}
          </div>

          <div class="todo-body">
            <div class="todo-t">
              <span class="todo-title" @click="open(it)">{{ it.title }}</span>
              <span class="badge" :class="LEVEL_META[it.level].cls" style="margin-left:6px">
                {{ LEVEL_META[it.level].text }}
              </span>
              <span v-if="it.amountCNY" class="todo-amt">¥{{ money(it.amountCNY, 'CNY').replace('¥','') }}</span>
            </div>
            <div class="todo-reason">
              {{ it.reason }}<template v-if="it.sub"><span class="reason-sep"> · </span>{{ it.sub }}</template>
            </div>
          </div>

          <div class="todo-acts">
            <el-button size="small" type="primary" plain @click="open(it)">
              {{ it.source === 'reply' ? '去回复' : it.source === 'ship' ? '打节点' : it.source === 'receipt' ? '登记收款' : it.source === 'quote' ? '看报价' : it.source === 'manual' ? '查看' : '记跟进' }}
            </el-button>
            <el-button v-if="it.source === 'manual'" size="small" @click="finishManual(it)">完成</el-button>
            <el-button v-if="it.source === 'manual'" size="small" @click="removeManual(it)">删除</el-button>
            <el-button v-else size="small" title="24 小时内不再提醒" @click="later(it)">稍后</el-button>
          </div>
        </div>
      </div>
    </div>

    <div class="note" style="margin-top:12px">
      提醒规则在「设置 → 跟进节奏与提醒」里可调：交期提前几天预警、报价剩几天提醒、客户消息多久没回算超时。
      <b>紧急</b>= 已造成损失风险（逾期未付、交期已过、消息超 48 小时未回）；<b>逼近</b>= 时间窗内；<b>建议</b>= 可择机处理。
      「稍后」只是静音 24 小时，不会让问题消失。
    </div>

    <div v-if="showNew" class="mask" @click.self="showNew = false">
      <div class="dlg" style="max-width:520px">
        <div class="dlg-hd"><h3>新建待办</h3><button class="x" @click="showNew = false">×</button></div>
        <div class="dlg-bd">
          <div class="field">
            <label>要做的事</label>
            <el-input v-model="draft.title" placeholder="例如：给 Northline 寄 CE 证书扫描件" @keyup.enter="submitNew" />
          </div>
          <div class="f2">
            <div class="field">
              <label>日期</label>
              <el-date-picker v-model="draft.due" type="date" value-format="YYYY-MM-DD" placeholder="默认今天" />
            </div>
            <div class="field">
              <label>关联客户（可选）</label>
              <el-select v-model="draft.customerId" filterable clearable placeholder="不关联">
                <el-option v-for="c in store.state.customers" :key="c.id" :label="c.company" :value="c.id" />
              </el-select>
            </div>
          </div>
          <div class="field">
            <label>备注</label>
            <el-input v-model="draft.note" type="textarea" :rows="2" placeholder="补充说明" />
          </div>
        </div>
        <div class="dlg-ft">
          <el-button @click="showNew = false">取消</el-button>
          <el-button type="primary" @click="submitNew">加入待办</el-button>
        </div>
      </div>
    </div>

    <FollowUpModal
      v-if="followTarget" :customer="followTarget"
      @close="followTarget = null" @saved="onFollowSaved"
    />
  </div>
</template>
