<script setup>
/**
 * PI 与收汇：列表 + 收款进度 + 执行节点进度 + 单票毛利。
 * 点「详情」打开抽屉，看这一单从签回到签收的全过程（节点 / 单证 / 成本 / 附件）。
 * 交付给客户的 PDF 先弹窗预览，确认后在预览里点「导出 PDF」。
 */
import { computed, ref, watch } from 'vue';
import PiFormModal from '../components/orders/PiFormModal.vue';
import PiSheetModal from '../components/orders/PiSheetModal.vue';
import ReceiptModal from '../components/orders/ReceiptModal.vue';
import PiDetailDrawer from '../components/orders/PiDetailDrawer.vue';
import PagePager from '../components/common/PagePager.vue';
import { store, loadState, loadDashboard, loadTodos } from '../stores/app.js';
import { toast } from '../utils/dialog.js';
import { takeFocus } from '../router/nav.js';
import { onMounted } from 'vue';
import { usePager } from '../composables/usePager.js';
import { useNarrow } from '../composables/useMediaQuery.js';
import { ORDERS } from '../utils/constants.js';
import { todayStr, diffDays } from '../utils/date.js';
import { money, fmtNum } from '../utils/format.js';
import { piTotal, piPaid, payStatus, paidPct } from '../utils/trade.js';
import { payClass, orderClass, tagType } from '../utils/status.js';

const flt = ref('全部');
const fltOpts = ['全部', '未付款', '部分付款', '已付清', ...ORDERS];
const showPi = ref(false);
const showPay = ref(false);
const editing = ref(null);
const payTarget = ref(null);
const sheetPi = ref(null);
const detailPi = ref(null);

/** 成本是否填过：决定毛利一列显示数字还是「未填」 */
const hasCost = (p) => (p.cost ? ['purchase','freight','insurance','customs','bank','commission']
  .reduce((s,k)=>s+(Number(p.cost[k])||0),0) > 0 : false);
const profitOf = (p) => {
  const rev = toCNY(piTotal(p), p.cur);
  const cost = ['purchase','freight','insurance','customs','bank','commission']
    .reduce((s,k)=>s+(Number(p.cost?.[k])||0),0);
  if (!cost || rev <= 0) return null;
  return { rev, cost, profit: rev - cost, margin: (rev - cost) / rev };
};

/** 执行进度：已完成节点数 */
const msDone = (p) => (p.milestones || []).filter((m) => m.date).length;

const rateOf = (c) => Number(store.state.rates?.[c]) || 1;
const toCNY = (a, c) => (Number(a) || 0) * rateOf(c);

const totals = computed(() => {
  let all = 0, paid = 0, profit = 0, costPis = 0, missingCost = 0;
  store.state.pis.forEach((p) => {
    all += toCNY(piTotal(p), p.cur);
    paid += toCNY(piPaid(p), p.cur);
    const pf = profitOf(p);
    if (pf) { profit += pf.profit; costPis += 1; } else { missingCost += 1; }
  });
  return { all, paid, gap: all - paid, profit, costPis, missingCost };
});

const list = computed(() => store.state.pis
  .filter((p) => flt.value === '全部' || payStatus(p) === flt.value || p.order === flt.value)
  .slice()
  .sort((a, b) => {
    const ca = a.order === '已完成' ? 1 : 0, cb = b.order === '已完成' ? 1 : 0;
    if (ca !== cb) return ca - cb;
    return String(a.ship || '9999').localeCompare(String(b.ship || '9999'));
  }));

const { page, pageSize, total, paged, range, reset } = usePager(list);
watch(flt, reset);
const narrow = useNarrow(900);

const custName = (id) => store.state.customers.find((c) => c.id === id)?.company || '—';
const custObj = (id) => store.state.customers.find((c) => c.id === id) || null;

function openNew() { editing.value = null; showPi.value = true; }
function openEdit(p) { editing.value = p; showPi.value = true; }
function openPay(p) { payTarget.value = p; showPay.value = true; }
function openSheet(p) { sheetPi.value = p; }
function openDetail(p) { detailPi.value = p; }

async function onDetailChanged() {
  await Promise.all([loadState(), loadDashboard(), loadTodos()]);
}

onMounted(() => {
  const f = takeFocus();
  if (!f?.piId) return;
  const p = store.state.pis.find((x) => x.id === f.piId);
  if (p) detailPi.value = p;
});

/** 交期 → 彩色标签（已过 / 7 天内 / 正常） */
const shipTag = (p) => {
  if (!p.ship) return { cls: 'b-gray', text: '—' };
  if (p.order === '已完成') return { cls: 'b-gray', text: p.ship };
  const d = diffDays(todayStr(), p.ship);
  if (d < 0) return { cls: 'b-red', text: `已过 ${-d} 天` };
  if (d <= 7) return { cls: 'b-amber', text: `${d} 天后` };
  return { cls: 'b-gray', text: p.ship };
};
const shipIsTag = (p) => shipTag(p).cls !== 'b-gray';
</script>

<template>
  <div class="wrap">
    <div class="toolbar">
      <span class="pill">合同总额 <b class="num">¥{{ fmtNum(totals.all) }}</b></span>
      <span class="pill">已收 <b class="num" style="color:var(--ok)">¥{{ fmtNum(totals.paid) }}</b></span>
      <span class="pill">未收 <b class="num" style="color:var(--dan)">¥{{ fmtNum(totals.gap) }}</b></span>
      <span class="pill" title="只统计已填成本的 PI">
        毛利 <b class="num" :style="{ color: totals.profit >= 0 ? 'var(--ok)' : 'var(--dan)' }">
          {{ totals.costPis ? '¥' + fmtNum(totals.profit) : '未填成本' }}
        </b>
        <span v-if="totals.costPis && totals.missingCost" class="tiny">· {{ totals.missingCost }} 票待填</span>
      </span>
      <div class="sp"></div>
      <el-select v-model="flt" style="width:130px">
        <el-option v-for="o in fltOpts" :key="o" :label="o" :value="o" />
      </el-select>
      <el-button type="primary" @click="openNew">新建 PI</el-button>
    </div>

    <div class="card">
      <div class="bd tbl-bd">
        <el-table :data="paged" class="tbl" row-key="id">
          <el-table-column label="PI 号" min-width="142">
            <template #default="{ row: p }">
              <div class="name num">{{ p.no }}</div>
              <div class="tiny">{{ p.incoterm }} · {{ p.date }}</div>
            </template>
          </el-table-column>

          <el-table-column label="客户" min-width="150">
            <template #default="{ row: p }">
              {{ custName(p.custId) }}
              <div class="tiny">{{ custObj(p.custId)?.name || '' }}</div>
            </template>
          </el-table-column>

          <el-table-column v-if="!narrow" label="品名" min-width="140">
            <template #default="{ row: p }">
              <div class="tiny" style="color:var(--ink)">
                {{ p.items?.[0]?.d || '—' }}<span v-if="(p.items || []).length > 1"> 等 {{ p.items.length }} 项</span>
              </div>
            </template>
          </el-table-column>

          <el-table-column label="金额" width="118" align="right">
            <template #default="{ row: p }">
              <div class="num">{{ money(piTotal(p), p.cur) }}</div>
              <div class="tiny">折 ¥{{ fmtNum(toCNY(piTotal(p), p.cur)) }}</div>
            </template>
          </el-table-column>

          <el-table-column label="收款进度" width="138">
            <template #default="{ row: p }">
              <div class="rowline">
                <div class="bar"><i :class="paidPct(p) >= 100 ? 'full' : paidPct(p) === 0 ? 'zero' : ''" :style="{ width: paidPct(p) + '%' }"></i></div>
                <span class="tiny num">{{ paidPct(p) }}%</span>
              </div>
              <div class="tiny" style="margin-top:3px">已收 {{ money(piPaid(p), p.cur) }}</div>
            </template>
          </el-table-column>

          <el-table-column label="付款状态" width="92">
            <template #default="{ row: p }">
              <el-tag :type="tagType(payClass(payStatus(p)))">{{ payStatus(p) }}</el-tag>
            </template>
          </el-table-column>

          <!-- 交期与执行进度合成一列：两者都是「发货这条线」上的信息，分开看反而要来回对 -->
          <el-table-column label="交期 / 进度" width="148">
            <template #default="{ row: p }">
              <div class="rowline" style="gap:6px">
                <el-tag v-if="shipIsTag(p)" :type="tagType(shipTag(p).cls)">{{ shipTag(p).text }}</el-tag>
                <span v-else class="tiny">{{ shipTag(p).text }}</span>
              </div>
              <div class="rowline" style="gap:6px;margin-top:4px" @click="openDetail(p)" title="点开看执行节点">
                <div class="bar" style="flex:1">
                  <i :class="msDone(p) >= 10 ? 'full' : msDone(p) === 0 ? 'zero' : ''" :style="{ width: (msDone(p) / 10 * 100) + '%' }"></i>
                </div>
                <span class="tiny num">{{ msDone(p) }}/10</span>
              </div>
            </template>
          </el-table-column>

          <el-table-column label="订单状态" width="92">
            <template #default="{ row: p }">
              <el-tag :type="tagType(orderClass(p.order))">{{ p.order }}</el-tag>
            </template>
          </el-table-column>

          <el-table-column v-if="!narrow" label="毛利" width="104" align="right">
            <template #default="{ row: p }">
              <template v-if="profitOf(p)">
                <div class="num" :style="{ color: profitOf(p).profit >= 0 ? 'var(--ok)' : 'var(--dan)' }">
                  ¥{{ fmtNum(profitOf(p).profit) }}
                </div>
                <div class="tiny">{{ (profitOf(p).margin * 100).toFixed(1) }}%</div>
              </template>
              <span v-else class="tiny" style="color:var(--warn)">未填成本</span>
            </template>
          </el-table-column>

          <el-table-column label="操作" width="206" align="right" :fixed="narrow ? false : 'right'">
            <template #default="{ row: p }">
              <div class="tcell-acts">
                <el-button size="small" type="primary" plain @click="openDetail(p)">详情</el-button>
                <el-button size="small" @click="openSheet(p)">PI</el-button>
                <el-button size="small" @click="openPay(p)">收款</el-button>
                <el-button size="small" @click="openEdit(p)">编辑</el-button>
              </div>
            </template>
          </el-table-column>

          <template #empty>
            <div class="empty"><b>没有符合条件的 PI</b>换个筛选，或新建一张形式发票</div>
          </template>
        </el-table>
      </div>

      <PagePager
        v-model:page="page" v-model:page-size="pageSize"
        :total="total" :range="range" unit="张"
      />
    </div>

    <div class="note" style="margin-top:12px">
      点<b>「详情」</b>打开这一单的全过程：执行节点（确认→排产→完工→验货→订舱→截关→开船→到港→清关→签收）、
      包装与 CI/装箱单、成本毛利、附件。付款状态由收款记录自动推导；
      <b>发货前必须核查尾款</b>，未结清不放单、不电放提单。
      毛利一列只对<b>已填成本</b>的 PI 有数——「未填成本」不等于不赚钱，是还没算。
    </div>

    <PiFormModal v-if="showPi" :pi="editing" @close="showPi = false" />
    <PiSheetModal v-if="sheetPi" :pi="sheetPi" @close="sheetPi = null" />
    <ReceiptModal v-if="showPay && payTarget" :pi="payTarget" @close="showPay = false" />
    <PiDetailDrawer
      v-if="detailPi" :pi="detailPi"
      @close="detailPi = null" @changed="onDetailChanged"
    />
  </div>
</template>
