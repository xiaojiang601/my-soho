/**
 * 业务看板。
 *
 * 改造要点（v2）：
 * 1. 「今日待办」取代原来的「今日待跟进」，五源合一，直接可操作
 * 2. KPI 从「流水口径」改为「流水 + 毛利」并列，并显式区分「未填成本」
 * 3. 新增应收账龄，回答「钱压在哪」
 * 4. 保留原有收汇柱图、阶段分布、风险提醒
 */

import { db } from '../db/index.js';
import { ok, wrap } from '../lib/http.js';
import { piTotal, piPaid, payStatus, toCNY } from '../lib/money.js';
import { today, diffDays } from '../lib/time.js';
import { buildTodos } from '../services/todos.js';
import { agingBuckets, monthlyProfit, piProfit } from '../services/profit.js';

export function registerDashboardRoutes(app) {
  app.get('/api/dashboard', wrap((req, res) => {
    const day = today();
    const monthKey = day.slice(0, 7);
    const rates = db().rates;

    const open = db().pis.filter((p) => p.order !== '已完成');

    // 毛利：只算成本已填的票，未填的单独计数，不混进合计
    const profit = monthlyProfit(monthKey);
    const monthIn = db().pis.reduce((s, p) => s + (p.receipts || [])
      .filter((r) => String(r.d).slice(0, 7) === monthKey)
      .reduce((a, r) => a + toCNY(rates, r.a, p.cur), 0), 0);

    const { items: todos, counts: todoCounts } = buildTodos();
    const aging = agingBuckets();

    const kpi = {
      openCNY: open.reduce((s, p) => s + toCNY(rates, piTotal(p), p.cur), 0),
      openCount: open.length,
      monthIn,
      monthProfit: profit.gross,
      profitKnown: profit.known,
      profitUnknown: profit.unknown,
      todoTotal: todoCounts.total,
      todoBad: todoCounts.bad,
      receivable: aging.total,
      overdue: aging.buckets.filter((b) => b.key !== 'current').reduce((s, b) => s + b.amountCNY, 0),
      unread: db().conversations.reduce((s, c) => s + (c.unread || 0), 0),
      dueFollow: db().customers.filter((c) => c.stage !== '已流失' && c.next && diffDays(day, c.next) <= 0).length,
    };

    const risks = [];
    db().pis.forEach((p) => {
      if (p.order === '已完成') return;
      const st = payStatus(p);
      const dd = p.ship ? diffDays(day, p.ship) : null;
      const company = db().customers.find((c) => c.id === p.custId)?.company || '';
      if (dd !== null && dd < 0 && st !== '已付清') {
        risks.push({ level: 'bad', text: `${p.no} 交期已过 ${-dd} 天，付款状态「${st}」，需重新确认排产并催款`, company });
      } else if (dd !== null && dd <= 7 && st !== '已付清') {
        risks.push({ level: 'warn', text: `${p.no} 距交期 ${dd} 天，${st}（未收 ${p.cur} ${(piTotal(p) - piPaid(p)).toFixed(2)}），发货前须结清`, company });
      }
    });
    db().quotes.forEach((q) => {
      const left = q.valid - diffDays(q.date, day);
      if (left > 5) return;
      const company = db().customers.find((c) => c.id === q.custId)?.company || '';
      if (left < 0) risks.push({ level: 'warn', text: `${q.product} 报价已过期 ${-left} 天，需重新锁价`, company });
      else risks.push({ level: 'warn', text: `${q.product} 报价 ${left} 天后失效`, company });
    });

    const months = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setDate(1);
      d.setMonth(d.getMonth() - i);
      months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    const monthly = months.map((mk) => ({
      month: mk,
      value: db().pis.reduce((s, p) => s + (p.receipts || [])
        .filter((r) => String(r.d).slice(0, 7) === mk)
        .reduce((a, r) => a + toCNY(rates, r.a, p.cur), 0), 0),
      profit: monthlyProfit(mk).gross,
    }));

    const stages = ['意向', '跟进中', '已成交', '已流失'].map((s) => ({
      stage: s, count: db().customers.filter((c) => c.stage === s).length,
    }));

    const dueList = db().customers
      .filter((c) => c.stage !== '已流失' && c.next && diffDays(day, c.next) <= 0)
      .sort((a, b) => ((a.next || '') < (b.next || '') ? -1 : 1))
      .slice(0, 6)
      .map((c) => ({ ...c, daysLate: diffDays(day, c.next) }));

    // 在途订单：只取最近几票，完整列表在订单页
    const pipeline = open
      .map((p) => {
        const ms = (p.milestones || []).filter((m) => m.date);
        const last = ms[ms.length - 1];
        const pr = piProfit(p, rates);
        return {
          piId: p.id, no: p.no, order: p.order,
          company: db().customers.find((c) => c.id === p.custId)?.company || '',
          ship: p.ship || '', shipIn: p.ship ? diffDays(day, p.ship) : null,
          stageKey: last?.key || '', progress: ms.length / 10,
          profitKnown: pr.known, margin: pr.margin,
        };
      })
      .sort((a, b) => (a.shipIn ?? 9999) - (b.shipIn ?? 9999))
      .slice(0, 5);

    ok(res, {
      kpi, risks: risks.slice(0, 6), monthly, stages, dueList, pipeline,
      todos: todos.slice(0, 8), todoCounts,
      aging, today: day,
    });
  }));
}
