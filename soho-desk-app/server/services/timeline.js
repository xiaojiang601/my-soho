/**
 * 客户轨迹：把跟进记录、往来消息、报价、PI/收汇、阶段变更汇成一条时间轴。
 */

import { db, uid, nowISO } from '../db/index.js';
import { num } from '../lib/money.js';
import { tsDay, locParts } from '../lib/time.js';
import { langLabel } from './lang.js';

const CH_LABEL = { whatsapp: 'WhatsApp', messenger: 'Messenger', email: '邮件' };

/** 新建一条跟进记录；同一天才写具体时刻，避免时间轴显示假时间 */
export function newLog(text, date, type = 'note') {
  const now = nowISO();
  const lt = locParts(now);
  const d = date || lt.date;
  const sameDay = d === lt.date;
  return {
    id: uid('lg'), d, x: text, type,
    at: sameDay ? now : `${d}T09:00:00.000Z`,
    t: sameDay ? lt.time : '',
  };
}

export function custTimeline(c) {
  const ev = [];
  const push = (e) => { if (e && e.at) ev.push(e); };

  if (c.createdAt) {
    const p = locParts(c.createdAt);
    push({
      id: 'ct_' + c.id, type: 'created', at: c.createdAt, title: '客户建档',
      date: p.date, time: p.time,
      text: `${c.company || c.name} 进入客户池`,
    });
  }

  (c.logs || []).forEach((l) => {
    const stage = l.type === 'stage';
    push({
      id: l.id, type: stage ? 'stage' : 'note', at: l.at || `${tsDay(l.d)}T09:00:00.000Z`,
      date: l.d || tsDay(l.at), time: l.t || '', text: l.x,
      title: stage ? '阶段变更' : '跟进记录', logId: l.id, editable: true,
    });
  });

  // 往来消息：按会话归属到客户
  const convs = db().conversations.filter((x) => x.customerId === c.id);
  const convIds = new Set(convs.map((x) => x.id));
  const chOf = (id) => (convs.find((x) => x.id === id) || {}).channel;
  db().messages.filter((m) => convIds.has(m.convId)).forEach((m) => {
    const out = m.dir === 'out';
    const p = locParts(m.ts);
    push({
      id: m.id, type: out ? 'msg_out' : 'msg_in', at: m.ts, date: p.date, time: p.time,
      title: out ? '发出消息' : '收到消息',
      text: (out ? (m.sentText || m.translation?.text) : (m.translation?.text)) || m.text,
      sub: [
        CH_LABEL[chOf(m.convId)] || '消息',
        m.lang ? langLabel(m.lang) : '',
        out ? (m.status === 'sent' ? '已送达' : m.status === 'draft' ? '未发出·草稿' : '') : '自动译为中文',
      ].filter(Boolean).join(' · '),
      convId: m.convId,
    });
  });

  db().quotes.filter((q) => q.custId === c.id).forEach((q) => {
    const d = tsDay(q.date) || tsDay(q.createdAt);
    push({
      id: q.id, type: 'quote', at: q.date ? `${d}T08:00:00.000Z` : q.createdAt,
      date: d, time: '', title: '报价',
      text: `${q.product} · ${q.cur} ${num(q.price)} × ${num(q.qty)}（有效 ${num(q.valid)} 天）`,
      amount: num(q.price) * num(q.qty), cur: q.cur,
    });
  });

  db().pis.filter((p) => p.custId === c.id).forEach((p) => {
    const total = (p.items || []).reduce((s, i) => s + num(i.q) * num(i.u), 0);
    push({
      id: p.id, type: 'pi', at: `${tsDay(p.date)}T08:30:00.000Z`, date: tsDay(p.date), time: '',
      title: '开立 PI', text: `${p.no} · ${p.incoterm} ${p.ship || ''} · 总额 ${p.cur} ${total.toFixed(2)} · ${p.order || '待确认'}`,
      amount: total, cur: p.cur,
    });
    (p.receipts || []).forEach((r, i) => {
      push({
        id: `${p.id}_r${i}`, type: 'receipt', at: `${tsDay(r.d)}T09:30:00.000Z`, date: tsDay(r.d), time: '',
        title: '收到货款', text: `${p.no} 到账 ${p.cur} ${num(r.a).toFixed(2)}`,
        amount: num(r.a), cur: p.cur,
      });
    });
  });

  ev.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const counts = ev.reduce((m, e) => { m[e.type] = (m[e.type] || 0) + 1; return m; }, {});
  counts.all = ev.length;
  return { customer: c, events: ev, counts };
}
