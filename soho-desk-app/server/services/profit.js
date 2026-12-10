/**
 * 单票毛利与应收账龄。
 *
 * 关键设计：成本未填时要能区分「赚了 0」和「不知道赚多少」。
 * 所以利润一律返回 { known: false } 而不是 0——看板宁可显示「未填成本」，
 * 也不能让一个假 0 混进合计里。
 *
 * 口径（写死在代码里，界面上也会标出来，避免各人算各人的）：
 *   收入 = PI 明细合计（外币，按锁价汇率折 CNY）
 *   成本 = 采购 + 海运 + 保险 + 报关 + 银行费 + 佣金（均为 CNY）
 *   毛利 = 收入 - 成本
 *   毛利率 = 毛利 / 收入
 * 注意：不含退税。退税率按商品 HS 编码差异极大，硬算会把毛利算高一截。
 */

import { db } from '../db/index.js';
import { num, piTotal, piPaid, toCNY } from '../lib/money.js';
import { today, diffDays } from '../lib/time.js';

export const COST_KEYS = [
  { key: 'purchase', label: '采购成本' },
  { key: 'freight', label: '海运费' },
  { key: 'insurance', label: '保险' },
  { key: 'customs', label: '报关 / 拖车' },
  { key: 'bank', label: '银行费用' },
  { key: 'commission', label: '佣金 / 其他' },
];

export function costTotal(cost) {
  return COST_KEYS.reduce((s, k) => s + num(cost?.[k.key]), 0);
}

/**
 * 单票毛利。
 * @returns {{known:boolean, revenueCNY:number, costCNY:number, profitCNY:number, margin:number}}
 */
export function piProfit(p, rates) {
  const revenueCNY = toCNY(rates, piTotal(p), p.cur);
  const costCNY = costTotal(p.cost);
  // 成本为 0 = 没填。PI 金额为 0 也是无意义数据，两种情况都标为「未知」
  if (!costCNY || revenueCNY <= 0) {
    return { known: false, revenueCNY, costCNY, profitCNY: 0, margin: 0 };
  }
  const profitCNY = revenueCNY - costCNY;
  return {
    known: true,
    revenueCNY,
    costCNY,
    profitCNY,
    margin: revenueCNY > 0 ? profitCNY / revenueCNY : 0,
  };
}

/**
 * 应收账龄：只统计未付清且未完成的 PI。
 * 账龄天数从「交期」起算（没交期就从开单日），因为交期才是合同约定的付款时点。
 */
export function agingBuckets() {
  const day = today();
  const rates = db().rates || {};
  const buckets = [
    { key: 'current', label: '未到期', min: -9999, max: 0, amountCNY: 0, count: 0, items: [] },
    { key: 'd30', label: '1–30 天', min: 1, max: 30, amountCNY: 0, count: 0, items: [] },
    { key: 'd60', label: '31–60 天', min: 31, max: 60, amountCNY: 0, count: 0, items: [] },
    { key: 'd90', label: '61–90 天', min: 61, max: 90, amountCNY: 0, count: 0, items: [] },
    { key: 'over', label: '90 天以上', min: 91, max: 99999, amountCNY: 0, count: 0, items: [] },
  ];

  db().pis.forEach((p) => {
    if (p.order === '已完成') return;
    const gap = piTotal(p) - piPaid(p);
    if (gap <= 0.005) return;
    const base = p.ship || p.date;
    const overdue = base ? -diffDays(base, day) : 0;
    const cny = toCNY(rates, gap, p.cur);
    const b = buckets.find((x) => overdue >= x.min && overdue <= x.max) || buckets[buckets.length - 1];
    b.amountCNY += cny;
    b.count += 1;
    b.items.push({
      piId: p.id, no: p.no, cur: p.cur, gap, amountCNY: cny, overdue,
      custId: p.custId, ship: p.ship || '',
    });
  });

  const total = buckets.reduce((s, b) => s + b.amountCNY, 0);
  buckets.forEach((b) => { b.pct = total > 0 ? b.amountCNY / total : 0; });
  return { buckets, total, today: day };
}

/** 看板用：本月毛利（只统计成本已填的 PI，并返回未填成本的数量） */
export function monthlyProfit(monthKey) {
  const rates = db().rates || {};
  let gross = 0;
  let known = 0;
  let unknown = 0;
  db().pis.forEach((p) => {
    if (String(p.date).slice(0, 7) !== monthKey) return;
    const r = piProfit(p, rates);
    if (r.known) { gross += r.profitCNY; known += 1; } else { unknown += 1; }
  });
  return { gross, known, unknown };
}
