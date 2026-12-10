/**
 * 待办中心：把散落在各处的「该做的事」汇成一条流。
 *
 * 五个来源，规则各不相同，但输出统一成一个 item：
 *  1. 客户跟进  —— 到了 next 日，或距上次跟进超过该客户的节奏天数
 *  2. PI 交期    —— 距交期 ≤ N 天 / 已过期，且订单未完成
 *  3. 收款       —— 有未收余额，且（已过交期 或 定金长期未到账）
 *  4. 报价到期   —— 有效期剩 ≤ N 天 / 已过期，且该客户未成交
 *  5. 未回消息   —— 客户最后一条消息超过 N 小时没回复
 *
 * 设计原则：
 *  - 每条 item 都带「为什么现在出现」的一句话理由（reason），不做黑盒提醒
 *  - 严重度只分 3 档：bad（已造成损失风险）/ warn（时间逼近）/ info（建议）
 *  - 用户可「忽略」某条，忽略记录存在 db.taskMutes，按 item.key + 窗口期生效
 *  - 所有阈值来自 settings.reminders，用户可改，不写死在代码里
 */

import { db } from '../db/index.js';
import { num, piTotal, piPaid, toCNY } from '../lib/money.js';
import { today, diffDays, tsDay } from '../lib/time.js';
import { DEFAULT_CADENCE, MILESTONE_KEYS } from '../db/migrate.js';
import { countryLabel } from '../lib/geo.js';

const LEVEL_WEIGHT = { bad: 0, warn: 1, info: 2 };

/** 提醒阈值：用户没配置过就用产品默认值 */
export function reminderCfg() {
  const r = db().settings?.reminders || {};
  return {
    enabled: r.enabled !== false,
    followDays: Number.isFinite(r.followDays) ? r.followDays : 0,
    shipWarningDays: Number.isFinite(r.shipWarningDays) ? r.shipWarningDays : 7,
    quoteExpireDays: Number.isFinite(r.quoteExpireDays) ? r.quoteExpireDays : 5,
    replyHours: Number.isFinite(r.replyHours) ? r.replyHours : 24,
    unreceivableDays: Number.isFinite(r.unreceivableDays) ? r.unreceivableDays : 30,
    desktop: r.desktop !== false,
  };
}

/** 该客户的跟进节奏天数：客户自定义 > 阶段默认 */
export function cadenceOf(c) {
  if (Number(c?.cadenceDays) > 0) return Number(c.cadenceDays);
  const table = db().settings?.cadence || DEFAULT_CADENCE;
  return Number(table[c?.stage] || 7);
}

/** 客户最后一次「真实接触」的时间：跟进记录 / 我方发出的消息，取较晚者 */
function lastTouchOf(custId) {
  const c = db().customers.find((x) => x.id === custId);
  let last = '';
  (c?.logs || []).forEach((l) => {
    const at = l.at || (l.d ? `${l.d}T09:00:00.000Z` : '');
    if (at > last) last = at;
  });
  const convIds = new Set(db().conversations.filter((v) => v.customerId === custId).map((v) => v.id));
  db().messages.forEach((m) => {
    if (m.dir !== 'out' || !convIds.has(m.convId)) return;
    if (m.ts > last) last = m.ts;
  });
  return last;
}

/** 逾期句子的统一措辞，避免每个分支各写一套 */
function lateText(days) {
  if (days === 0) return '今天到期';
  if (days < 0) return `逾期 ${-days} 天`;
  return `${days} 天后到期`;
}

/** 判断某条待办是否被用户静音（同一 key 在静音窗口内不再出现） */
function isMuted(key, nowMs) {
  const mutes = db().taskMutes || {};
  const until = mutes[key];
  return !!until && new Date(until).getTime() > nowMs;
}

/**
 * 生成全部待办（未过滤）。返回 { items, counts, cfg }
 * item: { key, source, level, title, reason, sub, dueDate, daysLate, link, amountCNY }
 */
export function buildTodos() {
  const cfg = reminderCfg();
  const day = today();
  const nowMs = Date.now();
  const rates = db().rates || {};
  const items = [];
  const custOf = (id) => db().customers.find((c) => c.id === id);

  if (!cfg.enabled) return { items: [], counts: { bad: 0, warn: 0, info: 0, total: 0 }, cfg };

  /* ---------- 1. 客户跟进 ---------- */
  db().customers.forEach((c) => {
    if (c.stage === '已流失') return;
    const cadence = cadenceOf(c);
    const last = lastTouchOf(c.id);
    const lastDay = last ? tsDay(last) : tsDay(c.createdAt || '');
    const sinceTouch = lastDay ? diffDays(lastDay, day) : 999;
    const dueOffset = c.next ? diffDays(day, c.next) : null;

    // 触发条件：显式设了 next 且已到/已过；或者没设 next 但已超出节奏天数
    let dueDays = null;
    let reason = '';
    if (dueOffset !== null && dueOffset <= cfg.followDays) {
      dueDays = dueOffset;
      reason = `计划跟进日${lateText(dueOffset)}`;
    } else if (!c.next && sinceTouch >= cadence) {
      dueDays = -(sinceTouch - cadence);
      reason = `已 ${sinceTouch} 天未联系，超出「${c.stage}」节奏 ${cadence} 天`;
    }
    if (dueDays === null) return;

    items.push({
      key: `follow:${c.id}`,
      source: 'follow',
      level: dueDays <= -3 ? 'bad' : dueDays <= 0 ? 'warn' : 'info',
      title: `${c.name || c.company} · 该跟进了`,
      reason,
      sub: [c.name, countryLabel(c.country), c.notes].filter(Boolean).join(' · ').slice(0, 80),
      dueDate: c.next || day,
      daysLate: dueDays,
      link: { route: 'crm', focus: { customerId: c.id } },
      action: 'follow',
      customerId: c.id,
    });
  });

  /* ---------- 2. PI 交期 + 3. 收款 ---------- */
  db().pis.forEach((p) => {
    if (p.order === '已完成') return;
    const cust = custOf(p.custId);
    const company = cust?.company || '未关联客户';
    const total = piTotal(p);
    const paid = piPaid(p);
    const gap = total - paid;
    const st = gap <= 0.005 ? '已付清' : paid > 0 ? '部分付款' : '未付款';
    const shipIn = p.ship ? diffDays(day, p.ship) : null;

    if (shipIn !== null && shipIn <= cfg.shipWarningDays) {
      items.push({
        key: `ship:${p.id}`,
        source: 'ship',
        level: shipIn < 0 ? 'bad' : shipIn <= 3 ? 'warn' : 'info',
        title: `${p.no} · ${shipIn < 0 ? '交期已过' : '交期临近'}`,
        reason: `交期 ${p.ship}，${lateText(shipIn)}；当前状态「${p.order}」`,
        sub: `${company} · ${p.cur} ${num(total).toFixed(2)} · ${st}`,
        dueDate: p.ship,
        daysLate: shipIn,
        link: { route: 'pi', focus: { piId: p.id } },
        action: 'milestone',
        piId: p.id,
        customerId: p.custId,
      });
    }

    // 收款：有欠款且（已过交期，或定金长期未到账）
    if (gap > 0.005 && total > 0) {
      const overdueShip = shipIn !== null && shipIn < 0;
      const idleDays = p.date ? diffDays(p.date, day) : 0;
      const staleDeposit = paid <= 0.005 && idleDays >= cfg.unreceivableDays;
      if (overdueShip || staleDeposit) {
        items.push({
          key: `receipt:${p.id}`,
          source: 'receipt',
          level: overdueShip ? 'bad' : 'warn',
          title: `${p.no} · 还有 ${p.cur} ${num(gap).toFixed(2)} 没收到`,
          reason: overdueShip
            ? `交期已过 ${-shipIn} 天仍未付清，发货前必须结清`
            : `开单 ${idleDays} 天，定金仍未到账`,
          sub: `${company} · 已收 ${p.cur} ${num(paid).toFixed(2)} / ${num(total).toFixed(2)}`,
          dueDate: p.ship || p.date,
          daysLate: overdueShip ? shipIn : -idleDays,
          link: { route: 'pi', focus: { piId: p.id } },
          action: 'receipt',
          piId: p.id,
          customerId: p.custId,
          amountCNY: toCNY(rates, gap, p.cur),
        });
      }
    }
  });

  /* ---------- 4. 报价到期 ---------- */
  db().quotes.forEach((q) => {
    const left = num(q.valid) - diffDays(q.date, day);
    if (left > cfg.quoteExpireDays) return;
    const cust = custOf(q.custId);
    // 该客户已经开了 PI 的报价，视为已成交，不再催
    const converted = db().pis.some((p) => p.custId === q.custId && String(p.date) >= String(q.date));
    if (converted) return;
    items.push({
      key: `quote:${q.id}`,
      source: 'quote',
      level: left < 0 ? 'warn' : 'info',
      title: `${q.no || q.product} · 报价${left < 0 ? '已过期' : '即将失效'}`,
      reason: left < 0
        ? `已过期 ${-left} 天，客户再要货需重新锁价`
        : `剩 ${left} 天，客户若还在犹豫，现在是推动签约的时点`,
      sub: `${cust?.company || '未关联客户'} · ${q.cur} ${num(q.price).toFixed(2)} × ${num(q.qty)}`,
      dueDate: q.date,
      daysLate: -left,
      link: { route: 'quote', focus: { quoteId: q.id } },
      action: 'quote',
      quoteId: q.id,
      customerId: q.custId,
    });
  });

  /* ---------- 5. 未回消息 ---------- */
  const msgByConv = new Map();
  db().messages.forEach((m) => {
    if (!msgByConv.has(m.convId)) msgByConv.set(m.convId, []);
    msgByConv.get(m.convId).push(m);
  });
  db().conversations.forEach((v) => {
    const list = (msgByConv.get(v.id) || []).slice().sort((a, b) => String(a.ts).localeCompare(String(b.ts)));
    const lastIn = [...list].reverse().find((m) => m.dir === 'in');
    if (!lastIn) return;
    // 客户最后一条之后，我方有没有回过
    const replied = list.some((m) => m.dir === 'out' && String(m.ts) > String(lastIn.ts));
    if (replied) return;
    const hours = (nowMs - new Date(lastIn.ts).getTime()) / 3600000;
    if (hours < cfg.replyHours) return;
    const h = Math.floor(hours);
    const cust = custOf(v.customerId);
    items.push({
      key: `reply:${v.id}`,
      source: 'reply',
      level: h >= 48 ? 'bad' : 'warn',
      title: `${v.name || v.company || '客户'} · 消息已 ${h} 小时未回`,
      reason: `客户最后一条消息在 ${h} 小时前，我方尚未回复`,
      sub: (lastIn.translation?.text || lastIn.text || '').slice(0, 70),
      dueDate: tsDay(lastIn.ts),
      daysLate: -Math.floor(h / 24),
      link: { route: 'inbox', focus: { convId: v.id } },
      action: 'reply',
      convId: v.id,
      customerId: cust?.id || v.customerId || '',
    });
  });

  const visible = items.filter((it) => !isMuted(it.key, nowMs));

  // 排序：等级优先，同等级按逾期天数（越负越靠前）
  visible.sort((a, b) => {
    const lv = LEVEL_WEIGHT[a.level] - LEVEL_WEIGHT[b.level];
    if (lv !== 0) return lv;
    return (a.daysLate || 0) - (b.daysLate || 0);
  });

  const counts = { bad: 0, warn: 0, info: 0, total: visible.length };
  visible.forEach((it) => { counts[it.level] += 1; });

  return { items: visible, counts, cfg };
}

/** 静音一条待办：默认 24 小时，可指定小时数 */
export function muteTodo(key, hours = 24) {
  db().taskMutes ||= {};
  db().taskMutes[key] = new Date(Date.now() + hours * 3600000).toISOString();
}

export function unmuteAll() {
  db().taskMutes = {};
}

/** 手动待办（不来自规则，用户自己加的一条），结构与规则项兼容 */
export function manualTodos() {
  return (db().tasks || [])
    .filter((t) => !t.done)
    .map((t) => ({
      key: `manual:${t.id}`,
      source: 'manual',
      level: t.due && t.due <= today() ? 'warn' : 'info',
      title: t.title,
      reason: t.due ? `自建待办 · ${t.due}` : '自建待办',
      sub: t.note || '',
      dueDate: t.due || '',
      daysLate: t.due ? diffDays(today(), t.due) : 0,
      link: t.customerId ? { route: 'crm', focus: { customerId: t.customerId } } : null,
      action: 'manual',
      id: t.id,
      customerId: t.customerId || '',
    }));
}

export { MILESTONE_KEYS };
