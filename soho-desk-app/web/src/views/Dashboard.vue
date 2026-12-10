<script setup>
/**
 * 业务看板。
 *
 * 版式按「今天要做什么 → 钱在哪 → 趋势」三层排：
 *  1. 今日待办（五源合一，直接可操作）—— 开工第一眼看这里
 *  2. KPI：订单金额 / 已收汇 / 本月毛利 / 应收未收
 *  3. 应收账龄 + 在途订单 / 收汇与毛利趋势 + 阶段分布 / 风险
 *
 * 毛利与流水并排，是为了让「收了多少钱」永远带着「赚了多少」一起出现。
 */
import { computed, onMounted, ref } from 'vue';
import FollowUpModal from '../components/customers/FollowUpModal.vue';
import PiDetailDrawer from '../components/orders/PiDetailDrawer.vue';
import { store, loadDashboard, loadState, loadInbox, loadTodos } from '../stores/app.js';
import { navigate } from '../router/nav.js';
import { fmtNum, compact, initials } from '../utils/format.js';
import { localClock, bestSendBJ, inContactWindow } from '../utils/date.js';
import { tagType } from '../utils/status.js';
import { countryLabel } from '../utils/geo.js';

const d = computed(() => store.dashboard);
const showFollow = ref(false);
const followTarget = ref(null);
const detailPi = ref(null);

const maxMonthly = computed(() => Math.max(1, ...(d.value?.monthly || []).map((m) => Math.max(m.value, Math.abs(m.profit)))));
const monthlyPct = (v) => Math.max(2, Math.round((Math.abs(v) / maxMonthly.value) * 100));

/**
 * 在途订单的交期紧急度 → 语义配色。
 * 只有「已过期」和「7 天内」值得用颜色提醒，其余（含无交期）一律灰，
 * 避免一整列都在抢眼导致没有重点。
 */
const shipClass = (inDays) => (
  inDays === null ? 'b-gray' : inDays < 0 ? 'b-red' : inDays <= 7 ? 'b-amber' : 'b-gray'
);

const SOURCE_META = {
  follow: { label: '跟进', ic: '◎' },
  ship: { label: '交期', ic: '▤' },
  receipt: { label: '收款', ic: '¥' },
  quote: { label: '报价', ic: '⇄' },
  reply: { label: '消息', ic: '▣' },
  manual: { label: '自办', ic: '✎' },
};
/** 级别不再用徽章，改用左侧色条（见 CSS 的 .tm-row[data-lv]），这里只留映射供 aria 用 */

/** 账龄里最该说的那一句 */
const agingWorst = computed(() => {
  const bs = d.value?.aging?.buckets || [];
  const worst = [...bs].reverse().find((b) => b.count > 0 && b.key !== 'current');
  if (!worst) return '';
  return `${worst.label} ¥${fmtNum(worst.amountCNY)}（${worst.count} 票）`;
});

async function refresh() {
  await Promise.all([loadDashboard(), loadState(), loadInbox(), loadTodos()]);
}

function openFollow(c) {
  followTarget.value = c;
  showFollow.value = true;
}

function openTodo(t) {
  if (t.source === 'follow') {
    const c = store.state.customers.find((x) => x.id === t.customerId);
    if (c) return openFollow(c);
  }
  if (t.link) navigate(t.link.route, { focus: t.link.focus });
}

function openPi(id) {
  const p = store.state.pis.find((x) => x.id === id);
  if (p) detailPi.value = p;
}

onMounted(() => { if (store.ready && !store.dashboard) loadDashboard().catch(() => {}); });
</script>

<template>
  <div class="wrap">
    <div v-if="store.state?.settings?.demo" class="banner">
      <span>当前是<b>示例数据</b>（客户 / PI / 会话 / 消息），用于先看结构。真实使用前可在「设置与备份」一键清空。</span>
      <span class="sp"></span>
      <el-button size="small" @click="navigate('settings')">去设置</el-button>
    </div>

    <div v-if="!d" class="loading">加载中…</div>

    <template v-else>
      <!-- 1. 今日待办 -->
      <div class="card" style="margin-bottom:12px">
        <div class="hd">
          <h3>今日待办</h3>
          <span class="hint">
            <b style="color:var(--dan)">{{ d.todoCounts.bad }}</b> 紧急 ·
            <b style="color:var(--warn)">{{ d.todoCounts.warn }}</b> 逼近 ·
            共 {{ d.todoCounts.total }} 条
          </span>
        </div>
        <div class="bd" style="padding:2px 14px 6px">
          <div v-if="!d.todos.length" class="empty">
            <b>今天没有需要处理的事</b>
            跟进、交期、收款、报价、消息都在安全区间
          </div>
          <div class="todo-mini">
            <button
              v-for="t in d.todos" :key="t.key"
              type="button" class="tm-row" :class="'lv-' + t.level" @click="openTodo(t)"
            >
              <span class="mini-src" :class="'src-' + t.source" :title="SOURCE_META[t.source]?.label">
                {{ SOURCE_META[t.source]?.ic }}
              </span>
              <span class="tm-main">
                <span class="tm-line">
                  <span class="tm-t">{{ t.title }}</span>
                  <span v-if="t.amountCNY" class="tm-amt">¥{{ fmtNum(t.amountCNY) }}</span>
                </span>
                <span class="tm-r">{{ t.reason }}</span>
              </span>
              <span class="go-arrow">›</span>
            </button>
          </div>
        </div>
        <div class="hd" style="border-top:1px solid var(--bd2);border-bottom:0;padding:8px 14px">
          <span class="tiny">只显示最紧急的 {{ d.todos.length }} 条</span>
          <el-button size="small" @click="navigate('todos')">查看全部待办</el-button>
        </div>
      </div>

      <!-- 2. KPI -->
      <div class="grid g4" style="margin-bottom:12px">
        <div class="card kpi">
          <div class="lb"><i class="dot" style="background:#2f6db5"></i>在手订单金额</div>
          <div class="vl">¥{{ fmtNum(d.kpi.openCNY) }}</div>
          <div class="ft">{{ d.kpi.openCount }} 张未完成 PI · 按锁价汇率折算</div>
        </div>
        <div class="card kpi">
          <div class="lb"><i class="dot" style="background:#1f8a4c"></i>本月已收汇</div>
          <div class="vl">¥{{ fmtNum(d.kpi.monthIn) }}</div>
          <div class="ft">计入 {{ d.today.slice(0, 7) }} 全部收款记录</div>
        </div>
        <div class="card kpi">
          <div class="lb"><i class="dot" style="background:#0d8f8f"></i>本月毛利</div>
          <div v-if="d.kpi.profitKnown" class="vl" :style="{ color: d.kpi.monthProfit >= 0 ? 'var(--ok)' : 'var(--dan)' }">
            ¥{{ fmtNum(d.kpi.monthProfit) }}
          </div>
          <div v-else class="vl" style="color:var(--mut);font-size:18px">未填成本</div>
          <div class="ft">
            <template v-if="d.kpi.profitKnown">
              {{ d.kpi.profitKnown }} 票已核算
              <span v-if="d.kpi.profitUnknown" style="color:var(--warn)">· {{ d.kpi.profitUnknown }} 票未填成本</span>
            </template>
            <template v-else>在 PI 详情里填成本，这里就有数</template>
          </div>
        </div>
        <div class="card kpi">
          <div class="lb"><i class="dot" style="background:#c03227"></i>应收未收</div>
          <div class="vl">¥{{ fmtNum(d.kpi.receivable) }}</div>
          <div class="ft">
            <span v-if="d.kpi.overdue" style="color:var(--dan)">逾期 ¥{{ fmtNum(d.kpi.overdue) }}</span>
            <span v-else>全部在账期内</span>
          </div>
        </div>
      </div>

      <!-- 3. 账龄 + 在途 -->
      <div class="grid g2e" style="margin-bottom:12px">
        <div class="card">
          <div class="hd">
            <h3>应收账龄</h3>
            <span class="hint">未付清 PI，从交期起算</span>
          </div>
          <div class="bd">
            <div v-for="b in d.aging.buckets" :key="b.key" style="margin-bottom:9px">
              <div class="rowline" style="justify-content:space-between;font-size:12px;margin-bottom:4px">
                <span>{{ b.label }}<span v-if="b.count" class="tiny"> · {{ b.count }} 票</span></span>
                <span class="num" :style="{ color: b.key === 'over' && b.count ? 'var(--dan)' : 'var(--mut)' }">
                  ¥{{ fmtNum(b.amountCNY) }}
                </span>
              </div>
              <div class="bar" style="height:6px">
                <i :style="{
                  width: Math.max(b.count ? 3 : 0, Math.round(b.pct * 100)) + '%',
                  background: b.key === 'current' ? '#2f6db5' : b.key === 'over' ? '#c03227' : '#d99a2b',
                }"></i>
              </div>
            </div>
            <div class="tiny" style="margin-top:6px">
              合计 <b class="num">¥{{ fmtNum(d.aging.total) }}</b>
              <span v-if="agingWorst"> · 最需盯：{{ agingWorst }}</span>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="hd">
            <h3>在途订单</h3>
            <span class="hint">按交期由近到远</span>
          </div>
          <div class="bd" style="padding:6px 16px 12px">
            <div v-if="!d.pipeline.length" class="empty"><b>没有在途订单</b>所有 PI 都已完成</div>
            <div v-for="p in d.pipeline" :key="p.piId" class="rowline pipe-row" @click="openPi(p.piId)">
              <div style="flex:1;min-width:0">
                <div class="name num" style="font-size:12.5px">{{ p.no }}</div>
                <div class="tiny">{{ p.company }} · {{ p.order }}</div>
              </div>
              <div class="bar" style="width:56px;flex:0 0 56px">
                <i :style="{ width: (p.progress * 100) + '%' }"></i>
              </div>
              <!-- 交期紧急度沿用项目语义：过期红 / 7 天内琥珀 / 更远或无交期灰，
                   配色统一交给 tagType() 映射，不在这里写死颜色 -->
              <el-tag :type="tagType(shipClass(p.shipIn))" disable-transitions>
                {{ p.shipIn === null ? '无交期' : p.shipIn < 0 ? '过 ' + (-p.shipIn) + ' 天' : p.shipIn + ' 天' }}
              </el-tag>
            </div>
          </div>
        </div>
      </div>

      <!-- 4. 趋势 + 阶段 -->
      <div class="grid g2" style="margin-bottom:12px">
        <div class="card">
          <div class="hd">
            <h3>近 6 个月收汇与毛利</h3>
            <span class="hint">
              <i class="lg-sq" style="background:#b9c6d3"></i>收汇
              <i class="lg-sq" style="background:#0d8f8f;margin-left:8px"></i>毛利
            </span>
          </div>
          <div class="bd">
            <div style="display:flex;align-items:flex-end;gap:10px;height:158px;padding-top:8px">
              <div v-for="m in d.monthly" :key="m.month" style="flex:1;display:flex;flex-direction:column;justify-content:flex-end;height:100%">
                <div class="tiny" style="text-align:center;margin-bottom:2px">{{ m.value ? compact(m.value) : '' }}</div>
                <div style="display:flex;align-items:flex-end;gap:2px;flex:1;justify-content:center">
                  <div
                    :style="{
                      width: '46%', height: monthlyPct(m.value) + '%', background: '#b9c6d3',
                      borderRadius: '3px 3px 0 0', minHeight: '3px',
                    }"
                    :title="'收汇 ¥' + fmtNum(m.value)"
                  ></div>
                  <div
                    :style="{
                      width: '46%', height: monthlyPct(m.profit) + '%',
                      background: m.profit >= 0 ? '#0d8f8f' : '#c03227',
                      borderRadius: '3px 3px 0 0', minHeight: m.profit ? '3px' : '0',
                    }"
                    :title="'毛利 ¥' + fmtNum(m.profit)"
                  ></div>
                </div>
                <div class="tiny" style="text-align:center;margin-top:5px">{{ m.month.slice(5) }}月</div>
              </div>
            </div>
            <div class="tiny" style="margin-top:6px">毛利柱只统计已填成本的 PI，无柱的月份不代表不赚钱。</div>
          </div>
        </div>

        <div class="card">
          <div class="hd"><h3>客户阶段分布</h3><span class="hint">共 {{ store.state.customers.length }} 家</span></div>
          <div class="bd">
            <div v-for="s in d.stages" :key="s.stage" style="margin-bottom:11px">
              <div class="rowline" style="justify-content:space-between;font-size:12.5px;margin-bottom:5px">
                <span>{{ s.stage }}</span>
                <span class="num" style="color:var(--mut)">
                  {{ s.count }} 家 · {{ Math.round((s.count / Math.max(1, store.state.customers.length)) * 100) }}%
                </span>
              </div>
              <div class="bar" style="height:6px">
                <i :style="{
                  width: Math.max(s.count ? 4 : 0, Math.round((s.count / Math.max(1, store.state.customers.length)) * 100)) + '%',
                  background: { 意向: '#d99a2b', 跟进中: '#2f6db5', 已成交: '#1f8a4c', 已流失: '#b7bfc9' }[s.stage],
                }"></i>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="grid g2">
        <div class="card">
          <div class="hd">
            <h3>今日待跟进</h3>
            <span class="hint">按对方当地时间判断联络窗口</span>
          </div>
          <div class="bd" style="padding:4px 16px 14px">
            <div v-if="!d.dueList.length" class="empty"><b>今日无待跟进</b>所有客户的跟进日都在未来</div>
            <div
              v-for="c in d.dueList" :key="c.id"
              class="rowline" style="padding:10px 0;border-bottom:1px dashed var(--bd2)"
            >
              <div class="av">{{ initials(c.name || c.company) }}</div>
              <div style="flex:1;min-width:0">
                <div class="name" style="font-size:13px">{{ c.name || c.company }}</div>
                <div class="tiny">
                  {{ c.company || '—' }} · {{ countryLabel(c.country) }} 当地 {{ localClock(c.tz) }}
                  <span v-if="inContactWindow(c.tz)" style="color:var(--ok)">· 联络窗口</span>
                  · 建议北京 {{ bestSendBJ(c.tz) }} 发送
                </div>
              </div>
              <div style="text-align:right">
                <el-tag :type="tagType(c.daysLate < 0 ? 'b-red' : 'b-amber')">
                  {{ c.daysLate < 0 ? '逾期 ' + (-c.daysLate) + ' 天' : '今日' }}
                </el-tag>
                <div style="margin-top:4px">
                  <el-button size="small" @click="openFollow(c)">记跟进</el-button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="hd"><h3>风险提醒</h3><span class="hint">交期 / 付款 / 报价有效期</span></div>
          <div class="bd" style="padding-top:8px">
            <div v-if="!d.risks.length" class="empty"><b>暂无风险项</b>交期与报价均在安全区间</div>
            <div
              v-for="(r, i) in d.risks" :key="i"
              style="display:flex;gap:9px;padding:8px 0;border-bottom:1px dashed var(--bd2);font-size:12.5px;line-height:1.6"
            >
              <i class="dot" :style="{ marginTop: '6px', background: r.level === 'bad' ? '#c03227' : '#d99a2b' }"></i>
              <div>
                {{ r.text }}
                <div v-if="r.company" class="tiny" style="margin-top:1px">{{ r.company }}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </template>

    <FollowUpModal
      v-if="showFollow && followTarget"
      :customer="followTarget"
      @close="showFollow = false"
      @saved="refresh"
    />
    <PiDetailDrawer
      v-if="detailPi" :pi="detailPi"
      @close="detailPi = null" @changed="refresh"
    />
  </div>
</template>
