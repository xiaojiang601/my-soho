<script setup>
import { computed, onMounted, ref } from 'vue';
import { fetchCustomerTimeline, addFollowLog, updateFollowLog, deleteFollowLog } from '../../api/customers.js';
import { loadState, loadDashboard } from '../../stores/app.js';
import { toast, confirmDelete } from '../../utils/dialog.js';
import { goConversation } from '../../composables/useInboxNav.js';
import { useMediaQuery } from '../../composables/useMediaQuery.js';
import { STAGES } from '../../utils/constants.js';
import { todayStr, localClock } from '../../utils/date.js';
import { stageClass, tagType, followDue } from '../../utils/status.js';
import { countryLabel, cityLabel } from '../../utils/geo.js';

const props = defineProps({ customer: { type: Object, required: true } });
const emit = defineEmits(['close', 'changed']);

const narrow = useMediaQuery('(max-width: 760px)');
const drawerSize = computed(() => (narrow.value ? '100%' : 640));

const data = ref(null);
const loading = ref(true);
const tab = ref('all');
const adding = ref(false);
const draft = ref({ text: '', date: todayStr(), next: '', stage: '' });
const editId = ref('');
const editText = ref('');
const busy = ref(false);

const TABS = [
  { k: 'all', label: '全部' },
  { k: 'note', label: '跟进' },
  { k: 'msg', label: '消息' },
  { k: 'quote', label: '报价' },
  { k: 'pi', label: 'PI / 收汇' },
  { k: 'stage', label: '阶段' },
];

const GROUP = {
  created: 'created', note: 'note', stage: 'stage',
  msg_in: 'msg', msg_out: 'msg',
  quote: 'quote', pi: 'pi', receipt: 'pi',
};

const META = {
  created: { ic: '◆', cls: 't-gray', name: '建档' },
  note: { ic: '✎', cls: 't-blue', name: '跟进' },
  stage: { ic: '⇄', cls: 't-amber', name: '阶段' },
  msg_in: { ic: '↙', cls: 't-green', name: '收到' },
  msg_out: { ic: '↗', cls: 't-violet', name: '发出' },
  quote: { ic: '¥', cls: 't-amber', name: '报价' },
  pi: { ic: '▤', cls: 't-blue', name: 'PI' },
  receipt: { ic: '✓', cls: 't-green', name: '收款' },
};

const events = computed(() => data.value?.events || []);
const counts = computed(() => data.value?.counts || {});
const shown = computed(() => (tab.value === 'all' ? events.value : events.value.filter((e) => GROUP[e.type] === tab.value)));

function tabCount(k) {
  if (k === 'all') return counts.value.all || 0;
  return events.value.filter((e) => GROUP[e.type] === k).length;
}

const due = computed(() => followDue(props.customer?.next, { withDate: true }));

async function load() {
  loading.value = true;
  try {
    data.value = await fetchCustomerTimeline(props.customer.id);
  } catch (e) { toast(e.message, 'error'); } finally { loading.value = false; }
}

function openAdd() {
  draft.value = { text: '', date: todayStr(), next: props.customer.next || '', stage: props.customer.stage || '' };
  adding.value = true;
}
async function saveAdd() {
  if (!draft.value.text.trim()) return toast('请填写沟通内容', 'error');
  busy.value = true;
  try {
    await addFollowLog(props.customer.id, draft.value);
    adding.value = false;
    await Promise.all([load(), loadState(), loadDashboard()]);
    emit('changed');
    toast('已记入轨迹', 'ok');
  } catch (e) { toast(e.message, 'error'); } finally { busy.value = false; }
}

function startEdit(e) { editId.value = e.logId; editText.value = e.text; }
async function saveEdit(e) {
  if (!editText.value.trim()) return toast('内容不能为空', 'error');
  try {
    await updateFollowLog(props.customer.id, e.logId, { text: editText.value });
    editId.value = '';
    await load();
    emit('changed');
    toast('已修改', 'ok');
  } catch (err) { toast(err.message, 'error'); }
}
async function removeLog(e) {
  if (!(await confirmDelete('删除这条跟进记录？', { detail: '删掉后不可恢复。' }))) return;
  try {
    await deleteFollowLog(props.customer.id, e.logId);
    await Promise.all([load(), loadState()]);
    emit('changed');
    toast('已删除', 'ok');
  } catch (err) { toast(err.message, 'error'); }
}

async function jump(e) {
  if (e.convId) await goConversation(e.convId);
  emit('close');
}

function whenOf(e) { return e.time ? `${e.date} ${e.time}` : e.date; }

onMounted(load);
</script>

<template>
  <el-drawer
    :model-value="true" direction="rtl" :size="drawerSize" :with-header="false"
    class="tl-drawer" @close="emit('close')"
  >
    <div class="tl">
      <header class="tl-hd">
        <div>
          <div class="tl-name">{{ customer.name || customer.company }}</div>
          <div class="tl-sub">
            {{ customer.name || '—' }} · {{ countryLabel(customer.country) }} {{ cityLabel(customer.country, customer.city) }}
            <span v-if="customer.tz !== undefined"> · 当地 {{ localClock(customer.tz) }}</span>
          </div>
        </div>
        <button class="tl-x" type="button" title="关闭" @click="emit('close')">✕</button>
      </header>

      <div class="tl-facts">
        <el-tag :type="tagType(stageClass(customer.stage))">{{ customer.stage }}</el-tag>
        <el-tag :type="tagType(due.cls)">{{ due.text }}</el-tag>
        <span class="tiny">归属 {{ customer.owner }} · 共 {{ counts.all || 0 }} 条轨迹</span>
      </div>

      <div class="tl-tabs">
        <button
          v-for="t in TABS" :key="t.k" type="button"
          class="tl-tab" :class="{ on: tab === t.k }" @click="tab = t.k"
        >{{ t.label }}<i>{{ tabCount(t.k) }}</i></button>
        <div style="flex:1"></div>
        <el-button size="small" type="primary" plain @click="openAdd">记跟进</el-button>
      </div>

      <div v-if="adding" class="tl-add">
        <el-input v-model="draft.text" type="textarea" :rows="3" placeholder="例如：已发送 CE 证书与工厂视频，客户确认技术参数，要求下周给最终价。" />
        <div class="tl-add-row">
          <el-date-picker v-model="draft.date" type="date" value-format="YYYY-MM-DD" :clearable="false" style="width:150px" />
          <el-select v-model="draft.stage" style="width:120px" placeholder="阶段不变">
            <el-option label="阶段不变" value="" />
            <el-option v-for="s in STAGES" :key="s" :label="s" :value="s" />
          </el-select>
          <div style="flex:1"></div>
          <el-button size="small" @click="adding = false">取消</el-button>
          <el-button size="small" type="primary" :loading="busy" @click="saveAdd">保存</el-button>
        </div>
      </div>

      <div class="tl-body">
        <div v-if="loading" class="tiny" style="padding:20px 0">正在读取轨迹…</div>
        <div v-else-if="!shown.length" class="tl-empty">
          <b>{{ tab === 'all' ? '还没有任何轨迹' : '这个分类下没有记录' }}</b>
          点右上「记跟进」写下第一次沟通，之后消息、报价、PI 会自动并进来。
        </div>

        <ul v-else class="tl-list">
          <li v-for="e in shown" :key="e.id" class="tl-item">
            <span class="tl-ic" :class="META[e.type]?.cls">{{ META[e.type]?.ic }}</span>
            <div class="tl-main">
              <div class="tl-row1">
                <span class="tl-type">{{ META[e.type]?.name || e.type }}</span>
                <span class="tl-title">{{ e.title }}</span>
                <span class="tl-when">{{ whenOf(e) }}</span>
              </div>

              <template v-if="editId === e.logId">
                <el-input v-model="editText" type="textarea" :rows="3" style="margin:6px 0" />
                <div class="tl-acts">
                  <el-button size="small" @click="editId = ''">取消</el-button>
                  <el-button size="small" type="primary" @click="saveEdit(e)">保存</el-button>
                </div>
              </template>
              <template v-else>
                <div class="tl-text">{{ e.text }}</div>
                <div v-if="e.sub" class="tl-meta">{{ e.sub }}</div>
                <div v-if="e.editable" class="tl-acts">
                  <button type="button" @click="startEdit(e)">编辑</button>
                  <button type="button" class="danger" @click="removeLog(e)">删除</button>
                </div>
                <div v-else-if="e.convId" class="tl-acts">
                  <button type="button" @click="jump(e)">去收件箱看这条 →</button>
                </div>
              </template>
            </div>
          </li>
        </ul>
      </div>
    </div>
  </el-drawer>
</template>

<style scoped>
/* width:100% 不是冗余：.tl 是 .el-drawer__body（display:flex）里唯一的子项，
   默认 flex:0 1 auto —— auto 的宽度基准是「内容宽度」，于是每个 tab 按自己
   内容的多寡算出不同宽度（475 / 476…），比内容盒（524）窄一截，
   右侧就留出一条白边，而且切 tab 时白边宽度还会变。
   min-width:0 只允许它缩到 0，并不会让它按容器宽来，所以必须显式给 width:100%。 */
.tl{display:flex;flex-direction:column;height:100%;gap:0;width:100%;max-width:100%;min-width:0}
.tl-hd{display:flex;align-items:flex-start;gap:12px;padding:2px 0 10px;border-bottom:1px solid var(--bd2)}
.tl-name{font-size:16px;font-weight:600;color:var(--ink);line-height:1.3}
.tl-sub{font-size:12px;color:var(--mut);margin-top:3px}
.tl-x{margin-left:auto;width:26px;height:26px;border:0;background:transparent;color:var(--mut);cursor:pointer;font-size:14px;border-radius:6px}
.tl-x:hover{background:#f1f4f7;color:var(--ink)}
.tl-facts{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:10px 0 2px}
.tl-tabs{display:flex;align-items:center;gap:4px;flex-wrap:wrap;padding:10px 0 8px;border-bottom:1px solid var(--bd2)}
.tl-tab{border:0;background:transparent;padding:4px 8px;border-radius:7px;font-size:12.5px;color:var(--mut);cursor:pointer;display:inline-flex;align-items:center;gap:4px}
.tl-tab i{font-style:normal;font-size:10.5px;background:#eef2f6;color:#7b8794;border-radius:8px;padding:0 5px;line-height:15px}
.tl-tab:hover{background:#f4f7fa;color:var(--ink)}
.tl-tab.on{background:#eaf2fd;color:#1a5fbf;font-weight:600}
.tl-tab.on i{background:#d7e6fb;color:#1a5fbf}
.tl-add{background:#f8fafc;border:1px solid var(--bd2);border-radius:9px;padding:10px;margin:10px 0 4px}
.tl-add-row{display:flex;align-items:center;gap:8px;margin-top:8px;flex-wrap:wrap}
/* scrollbar-gutter:stable —— 常驻滚动条槽位。
   各 tab 条目数不同，需要滚动条时占 15px、不需要时不占，
   否则切 tab 内容右边界会跳，看着像「右边忽然空一块」。 */
.tl-body{flex:1;overflow-y:auto;scrollbar-gutter:stable;padding-top:12px;min-width:0}
.tl-empty{font-size:12.5px;color:var(--mut);padding:26px 0;text-align:center;line-height:1.8}
.tl-empty b{display:block;color:var(--ink);font-size:13px;margin-bottom:4px}
.tl-list{list-style:none;margin:0;padding:0}
.tl-item{display:flex;gap:10px;padding:11px 0;border-bottom:1px dashed var(--bd2)}
.tl-item:last-child{border-bottom:0}
.tl-ic{flex:0 0 22px;width:22px;height:22px;border-radius:50%;display:grid;place-items:center;font-size:11px;margin-top:1px}
.t-blue{background:#e8f0fd;color:#1a5fbf}
.t-green{background:#e6f5ec;color:#1a7f45}
.t-amber{background:#fdf2e0;color:#9a6a10}
.t-gray{background:#eef1f4;color:#5d6773}
.t-violet{background:#f0eafb;color:#6b3fa0}
.tl-main{flex:1;min-width:0}
.tl-row1{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.tl-type{font-size:11px;color:#7b8794;background:#f1f4f7;border-radius:5px;padding:1px 6px}
.tl-title{font-size:13px;font-weight:600;color:var(--ink)}
.tl-when{margin-left:auto;font-size:11.5px;color:var(--mut);font-variant-numeric:tabular-nums}
.tl-text{font-size:12.5px;color:#3b4652;line-height:1.7;margin-top:5px;word-break:break-word}
.tl-meta{font-size:11.5px;color:var(--mut);margin-top:3px}
.tl-acts{display:flex;gap:10px;margin-top:6px}
.tl-acts button{border:0;background:transparent;padding:0;font-size:11.5px;color:#4a7ebb;cursor:pointer}
.tl-acts button:hover{text-decoration:underline}
.tl-acts button.danger{color:#c0392b}
@media (max-width:760px){
  .tl-when{margin-left:0}
}
</style>
