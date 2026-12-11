<script setup>
/** 客户跟进：列表 + 筛选 + 分页；表单、记跟进、轨迹、AI 邮件都是独立组件 */
import { computed, onMounted, ref, watch } from 'vue';
import CustomerFormModal from '../components/customers/CustomerFormModal.vue';
import FollowUpModal from '../components/customers/FollowUpModal.vue';
import CustomerTimeline from '../components/customers/CustomerTimeline.vue';
import DraftModal from '../components/mail/DraftModal.vue';
import PagePager from '../components/common/PagePager.vue';
import { store } from '../stores/app.js';
import { takeFocus } from '../router/nav.js';
import { usePager } from '../composables/usePager.js';
import { useNarrow } from '../composables/useMediaQuery.js';
import { STAGES } from '../utils/constants.js';
import { localClock, inContactWindow, todayStr, diffDays } from '../utils/date.js';
import { initials } from '../utils/format.js';
import { stageClass, tagType, followDue } from '../utils/status.js';
import { countryLabel, cityLabel } from '../utils/geo.js';

const kw = ref('');
const stage = ref('全部');
const who = ref('全部');
const stageOpts = ['全部', ...STAGES];
const whoOpts = ['全部', '我的'];

const showForm = ref(false);
const showFollow = ref(false);
const showDraft = ref(false);
const showTimeline = ref(false);
const editing = ref(null);
const target = ref(null);

const list = computed(() => {
  const k = kw.value.trim().toLowerCase();
  return store.state.customers
    .filter((c) => {
      if (stage.value !== '全部' && c.stage !== stage.value) return false;
      if (who.value === '我的' && c.owner !== store.state.owner) return false;
      if (k && !`${c.company} ${c.name} ${c.country} ${c.city} ${c.notes || ''}`.toLowerCase().includes(k)) return false;
      return true;
    })
    .sort((a, b) => {
      const ca = a.stage === '已流失' ? 1 : 0, cb = b.stage === '已流失' ? 1 : 0;
      if (ca !== cb) return ca - cb;
      return String(a.next || '9999-12-31').localeCompare(String(b.next || '9999-12-31'));
    });
});

const { page, pageSize, total, paged, range, reset } = usePager(list);
const narrow = useNarrow(900);
watch([kw, stage, who], reset);

const piCount = (id) => store.state.pis.filter((p) => p.custId === id).length;

/** 最近一次跟进：取跟进记录里日期最大的一条，阶段变更也会留痕 */
const lastFollow = (c) => {
  const logs = c.logs || [];
  if (!logs.length) return null;
  const last = logs.reduce((a, b) => (String(b.d || '') > String(a.d || '') ? b : a));
  const date = String(last.d || String(last.at || '').slice(0, 10)).slice(0, 10);
  if (!date) return null;
  const days = diffDays(date, todayStr());
  return { date, text: days <= 0 ? '今天' : days === 1 ? '昨天' : `${days} 天前` };
};

/** 下次跟进日 → 彩色标签文案 */
const followTag = (c) => followDue(c.next);

function openNew() { editing.value = null; showForm.value = true; }
function openEdit(c) { editing.value = c; showForm.value = true; }
function openFollow(c) { target.value = c; showFollow.value = true; }
function openDraft(c) { target.value = c; showDraft.value = true; }
function openTimeline(c) { target.value = c; showTimeline.value = true; }

/**
 * 从别的页面跳进来时（takeFocus），把搜索词预设成这家客户，
 * 保证列表查出来就是这一条；需要时同时打开轨迹抽屉。
 */
onMounted(() => {
  const f = takeFocus();
  if (!f?.customerId) return;
  const c = store.state.customers.find((x) => x.id === f.customerId);
  if (!c) return;
  kw.value = c.name || c.company || '';
  stage.value = '全部';
  who.value = '全部';
  if (f.openTimeline) { target.value = c; showTimeline.value = true; }
});
</script>

<template>
  <div class="wrap">
    <div class="toolbar">
      <el-input v-model="kw" placeholder="搜索公司 / 联系人 / 国家 / 需求" clearable style="width:260px" />
      <el-select v-model="stage" style="width:120px">
        <el-option v-for="s in stageOpts" :key="s" :label="s" :value="s" />
      </el-select>
      <el-select v-model="who" style="width:100px">
        <el-option v-for="o in whoOpts" :key="o" :label="o" :value="o" />
      </el-select>
      <span class="tiny">共 {{ total }} 家</span>
      <div class="sp"></div>
      <el-button type="primary" @click="openNew">新建客户</el-button>
    </div>

    <div class="card">
      <div class="bd tbl-bd">
        <el-table :data="paged" class="tbl" row-key="id">
          <el-table-column label="客户" min-width="230">
            <template #default="{ row: c }">
              <div class="person">
                <div class="av">{{ initials(c.name || c.company) }}</div>
                <div>
                  <div class="name link" :title="'查看跟进轨迹'" @click="openTimeline(c)">{{ c.name || c.company || '未命名客户' }}</div>
                  <div class="tiny">{{ [c.company, c.email || '无邮箱', c.phone].filter(Boolean).join(' · ') }}</div>
                </div>
              </div>
            </template>
          </el-table-column>

          <el-table-column label="国家 / 时区" min-width="170">
            <template #default="{ row: c }">
              {{ countryLabel(c.country) }}
              <div class="tiny">
                {{ cityLabel(c.country, c.city) }} · {{ c.tz >= 0 ? 'UTC+' : 'UTC' }}{{ c.tz }} · 当地 {{ localClock(c.tz) }}
                <span v-if="inContactWindow(c.tz)" style="color:var(--ok)">联络窗口</span>
              </div>
            </template>
          </el-table-column>

          <el-table-column label="阶段" width="96">
            <template #default="{ row: c }">
              <el-tag :type="tagType(stageClass(c.stage))">{{ c.stage }}</el-tag>
            </template>
          </el-table-column>

          <el-table-column label="最近跟进" min-width="130">
            <template #default="{ row: c }">
              <template v-if="lastFollow(c)">
                <div class="num">{{ lastFollow(c).date }}</div>
                <div class="tiny">{{ lastFollow(c).text }}</div>
              </template>
              <span v-else class="tiny">暂无跟进</span>
            </template>
          </el-table-column>

          <el-table-column label="下次跟进" min-width="150">
            <template #default="{ row: c }">
              <el-tag v-if="followTag(c).cls !== 'b-gray'" :type="tagType(followTag(c).cls)">{{ followTag(c).text }}</el-tag>
              <span v-else class="tiny">{{ followTag(c).text }}</span>
            </template>
          </el-table-column>

          <el-table-column v-if="!narrow" label="PI" width="72" align="right">
            <template #default="{ row: c }">
              <span class="num">{{ piCount(c.id) || '—' }}</span>
            </template>
          </el-table-column>

          <el-table-column label="操作" width="270" align="right" :fixed="narrow ? false : 'right'">
            <template #default="{ row: c }">
              <div class="tcell-acts">
                <el-button size="small" type="primary" plain @click="openDraft(c)">写邮件</el-button>
                <el-button size="small" @click="openTimeline(c)">轨迹</el-button>
                <el-button size="small" @click="openFollow(c)">记跟进</el-button>
                <el-button size="small" @click="openEdit(c)">编辑</el-button>
              </div>
            </template>
          </el-table-column>

          <template #empty>
            <div class="empty"><b>没有匹配的客户</b>换个筛选条件，或新建一个客户</div>
          </template>
        </el-table>
      </div>

      <PagePager
        v-model:page="page" v-model:page-size="pageSize"
        :total="total" :range="range" unit="家"
      />
    </div>

    <div class="note" style="margin-top:12px">
      跟进节奏：新询盘 2–6 小时内首回；日常跟进默认 <b>7 天后</b>；关键谈判节点按 <b>24–48 小时</b>跟进。
      建议在对方当地 <b>9:00–11:00</b> 发送。收件箱里收到的消息会自动匹配到对应客户。
    </div>

    <CustomerFormModal
      v-if="showForm" :customer="editing" @close="showForm = false"
    />
    <FollowUpModal
      v-if="showFollow && target" :customer="target" @close="showFollow = false"
    />
    <DraftModal v-if="showDraft && target" :customer="target" :items="store.state.pis" @close="showDraft = false" />
    <CustomerTimeline
      v-if="showTimeline && target" :customer="target" :key="target.id"
      @close="showTimeline = false"
    />
  </div>
</template>
