/**
 * 客户轨迹：把跟进记录、往来消息、报价、PI/收汇、阶段变更汇成一条时间轴。
 */

import { db, uid, nowISO } from '../db/index.js';
import { num } from '../lib/money.js';
import { tsDay, locParts } from '../lib/time.js';
import { langLabel } from './lang.js';

const CH_LABEL = { whatsapp: 'WhatsApp', messenger: 'Messenger', email: '邮件' };

/** 本地日期时间 → UTC ISO；at 用字符串排序即等于时间顺序 */
export function atOf(day, hhmmss = '09:00:00') {
  const d = String(day || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return nowISO();
  const t = new Date(`${d}T${hhmmss}`);
  return Number.isNaN(t.getTime()) ? nowISO() : t.toISOString();
}

/** at → 本地展示时间 YYYY-MM-DD HH:mm:ss，和排序用同一个 at */
function partsOf(at) {
  const p = locParts(at);
  const ms = new Date(at);
  const ss = Number.isNaN(ms.getTime()) ? '00' : String(ms.getSeconds()).padStart(2, '0');
  return { date: p.date, time: p.time ? `${p.time}:${ss}` : '' };
}

/** 用户选的日期 + 当前时刻：补记历史也带真实时刻，排序不会落在假时间上 */
export function stampFor(date) {
  const p = partsOf(nowISO());
  const d = date || p.date;
  return { d, at: atOf(d, p.time), t: p.time };
}

/** 新建一条跟进记录：始终带精确到秒的时刻 */
export function newLog(text, date, type = 'note') {
  const { d, at, t } = stampFor(date);
  return { id: uid('lg'), d, x: text, type, at, t };
}

export function custTimeline(c) {
  const ev = [];
  /** 轨迹里每条都显示到秒：老数据可能只存 HH:mm，或干脆没存时间 */
  const push = (e) => {
    if (!e || !e.at) return;
    const p = partsOf(e.at);
    const [h = '00', m = '00', s = '00'] = String(e.time || p.time || '').split(':');
    e.time = `${h.padStart(2, '0')}:${m.padStart(2, '0')}:${s.padStart(2, '0')}`;
    e.date = e.date || p.date;
    ev.push(e);
  };

  if (c.createdAt) {
    const p = partsOf(c.createdAt);
    push({
      id: 'ct_' + c.id, type: 'created', at: c.createdAt, title: '客户建档',
      date: p.date, time: p.time,
      text: `${c.name || c.company} 进入客户池`,
    });
  }

  (c.logs || []).forEach((l) => {
    const stage = l.type === 'stage';
    // 老数据的 at 是写死的 UTC 09:00，改回本地 09:00，展示与排序才一致
    const legacy = !l.t && String(l.at || '').endsWith('T09:00:00.000Z');
    const at = legacy ? atOf(l.d || String(l.at).slice(0, 10), '09:00:00') : (l.at || atOf(l.d));
    const p = partsOf(at);
    push({
      id: l.id, type: stage ? 'stage' : 'note', at,
      date: l.d || p.date, time: l.t || p.time, text: l.x,
      title: stage ? '阶段变更' : '跟进记录', logId: l.id, editable: true,
    });
  });

  // 往来消息：按会话归属到客户
  const convs = db().conversations.filter((x) => x.customerId === c.id);
  const convIds = new Set(convs.map((x) => x.id));
  const chOf = (id) => (convs.find((x) => x.id === id) || {}).channel;
  db().messages.filter((m) => convIds.has(m.convId)).forEach((m) => {
    const out = m.dir === 'out';
    const p = partsOf(m.ts);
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
    const raw = String(q.date || '');
    const d = tsDay(raw) || tsDay(q.createdAt);
    const stamp = raw.length > 10 ? raw.slice(11, 19) : '00:00:00';
    const at = atOf(d, stamp);
    const p = partsOf(at);
    push({
      id: q.id, type: 'quote', at,
      date: d, time: p.time || stamp, title: '报价',
      text: `${q.product} · ${q.cur} ${num(q.price)} × ${num(q.qty)}（有效 ${num(q.valid)} 天）`,
      amount: num(q.price) * num(q.qty), cur: q.cur,
    });
  });

  db().pis.filter((p) => p.custId === c.id).forEach((p) => {
    const total = (p.items || []).reduce((s, i) => s + num(i.q) * num(i.u), 0);
    const piAt = p.createdAt || atOf(tsDay(p.date), '08:30:00');
    const pp = partsOf(piAt);
    push({
      id: p.id, type: 'pi', at: piAt, date: tsDay(p.date) || pp.date, time: pp.time,
      title: '开立 PI', text: `${p.no} · ${p.incoterm} ${p.ship || ''} · 总额 ${p.cur} ${total.toFixed(2)} · ${p.order || '待确认'}`,
      amount: total, cur: p.cur,
    });
    (p.receipts || []).forEach((r, i) => {
      const rAt = r.at || atOf(tsDay(r.d), '09:30:00');
      const rp = partsOf(rAt);
      push({
        id: `${p.id}_r${i}`, type: 'receipt', at: rAt, date: tsDay(r.d) || rp.date, time: rp.time,
        title: '收到货款', text: `${p.no} 到账 ${p.cur} ${num(r.a).toFixed(2)}`,
        amount: num(r.a), cur: p.cur,
      });
    });
  });

  ev.sort((a, b) => String(b.at).localeCompare(String(a.at)) || String(b.id).localeCompare(String(a.id)));
  const counts = ev.reduce((m, e) => { m[e.type] = (m[e.type] || 0) + 1; return m; }, {});
  counts.all = ev.length;
  return { customer: c, events: ev, counts };
}
