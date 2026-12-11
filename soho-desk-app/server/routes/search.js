/**
 * 全局搜索：跨客户 / PI / 报价 / 消息 / 跟进记录。
 *
 * 没有引入全文索引的原因：SOHO 的数据量（千级）用一次 JSON 扫描就够快，
 * 上 FTS5 分词对中文并不友好，反而会把"178"这类价格搜成搜不到。
 * 这里用「字段匹配 + 打分排序」，命中标题 > 编号 > 正文。
 *
 * 前缀语法：
 *   c:xxx  只在客户里搜
 *   p:xxx  只在 PI 里搜
 *   q:xxx  只在报价里搜
 *   m:xxx  只在消息里搜
 */

import { db } from '../db/index.js';
import { ok, wrap } from '../lib/http.js';
import { num, piTotal, piPaid } from '../lib/money.js';
import { tsDay } from '../lib/time.js';
import { countryLabel } from '../lib/geo.js';

const LIMIT_PER_GROUP = 6;

/** 拆出搜索范围前缀与关键词 */
function parseQuery(raw) {
  const s = String(raw || '').trim();
  const m = /^([cpmq]):\s*(.+)$/i.exec(s);
  if (m) return { scope: m[1].toLowerCase(), kw: m[2].toLowerCase() };
  return { scope: '', kw: s.toLowerCase() };
}

/** 命中位置打分：出现在开头最相关 */
function score(hay, kw, weight) {
  if (!hay) return 0;
  const h = String(hay).toLowerCase();
  const i = h.indexOf(kw);
  if (i < 0) return 0;
  return (i === 0 ? weight * 2 : weight) + Math.max(0, 20 - i) * 0.1;
}

/** 把命中的关键词包成 <mark>，长度限制避免长文本把前端撑爆 */
function excerpt(text, kw, len = 90) {
  const s = String(text || '');
  const i = s.toLowerCase().indexOf(kw);
  if (i < 0) return s.slice(0, len);
  const from = Math.max(0, i - 30);
  let out = s.slice(from, from + len);
  const j = out.toLowerCase().indexOf(kw);
  if (j >= 0) {
    out = out.slice(0, j) + '[' + out.slice(j, j + kw.length) + ']' + out.slice(j + kw.length);
  }
  return (from > 0 ? '…' : '') + out + (from + len < s.length ? '…' : '');
}

export function registerSearchRoutes(app) {
  app.get('/api/search', wrap((req, res) => {
    const { scope, kw } = parseQuery(req.query.q);
    if (!kw || kw.length < 1) return ok(res, { q: '', groups: [], total: 0 });

    const groups = [];
    const want = (g) => !scope || scope === g;
    const custName = (id) => db().customers.find((c) => c.id === id)?.company || '';

    /* 客户 */
    if (want('c')) {
      const hits = db().customers
        .map((c) => {
          const s = score(c.company, kw, 10) + score(c.name, kw, 9)
            + score(c.country, kw, 3) + score(c.city, kw, 3)
            + score(c.email, kw, 4) + score(c.phone, kw, 4)
            + score(c.notes, kw, 2);
          return s > 0 ? {
            s, id: c.id, type: 'customer',
            title: c.name || c.company,
            sub: [c.name, countryLabel(c.country), c.stage, c.owner].filter(Boolean).join(' · '),
            text: excerpt(`${c.company} ${c.name} ${c.notes || ''}`, kw),
            link: { route: 'crm', focus: { customerId: c.id } },
          } : null;
        })
        .filter(Boolean).sort((a, b) => b.s - a.s).slice(0, LIMIT_PER_GROUP);
      if (hits.length) groups.push({ key: 'customer', label: '客户', items: hits });
    }

    /* PI */
    if (want('p')) {
      const hits = db().pis
        .map((p) => {
          const itemsText = (p.items || []).map((i) => i.d).join(' ');
          const s = score(p.no, kw, 10) + score(itemsText, kw, 6)
            + score(p.notes, kw, 2) + score(custName(p.custId), kw, 5)
            + score(p.shipDoc?.blNo, kw, 6);
          return s > 0 ? {
            s, id: p.id, type: 'pi',
            title: p.no,
            sub: `${custName(p.custId) || '未关联客户'} · ${p.cur} ${num(piTotal(p)).toFixed(2)} · ${p.order}`,
            text: excerpt(`${itemsText} ${p.notes || ''}`, kw),
            link: { route: 'pi', focus: { piId: p.id } },
            meta: { paid: piPaid(p), total: piTotal(p), cur: p.cur, date: p.date },
          } : null;
        })
        .filter(Boolean).sort((a, b) => b.s - a.s).slice(0, LIMIT_PER_GROUP);
      if (hits.length) groups.push({ key: 'pi', label: 'PI / 订单', items: hits });
    }

    /* 报价 */
    if (want('q')) {
      const hits = db().quotes
        .map((q) => {
          const itemsText = (q.items || []).map((i) => i.d).join(' ');
          const s = score(q.no, kw, 10) + score(itemsText, kw, 7) + score(q.product, kw, 6)
            + score(custName(q.custId), kw, 5);
          return s > 0 ? {
            s, id: q.id, type: 'quote',
            title: q.no || q.product,
            sub: `${custName(q.custId) || '未关联客户'} · ${q.cur} ${num(q.price).toFixed(2)} × ${num(q.qty)} · ${q.date}`,
            text: excerpt(`${itemsText} ${q.notes || ''}`, kw),
            link: { route: 'quote', focus: { quoteId: q.id } },
          } : null;
        })
        .filter(Boolean).sort((a, b) => b.s - a.s).slice(0, LIMIT_PER_GROUP);
      if (hits.length) groups.push({ key: 'quote', label: '报价', items: hits });
    }

    /* 消息 */
    if (want('m')) {
      const convOf = (id) => db().conversations.find((c) => c.id === id);
      const hits = db().messages
        .map((m) => {
          const s = score(m.text, kw, 8) + score(m.translation?.text, kw, 6) + score(m.sentText, kw, 6);
          if (s <= 0) return null;
          const v = convOf(m.convId);
          if (!v) return null;
          return {
            s, id: m.id, type: 'message',
            title: v.name || v.company || '会话',
            sub: `${v.channel === 'whatsapp' ? 'WhatsApp' : v.channel === 'messenger' ? 'Messenger' : '消息'} · ${tsDay(m.ts)} · ${m.dir === 'in' ? '客户发来' : '我方发出'}`,
            text: excerpt(m.text, kw),
            link: { route: 'inbox', focus: { convId: v.id } },
          };
        })
        .filter(Boolean).sort((a, b) => b.s - a.s).slice(0, LIMIT_PER_GROUP);
      if (hits.length) groups.push({ key: 'message', label: '消息', items: hits });
    }

    /* 跟进记录 */
    if (!scope) {
      const hits = [];
      db().customers.forEach((c) => {
        (c.logs || []).forEach((l) => {
          const s = score(l.x, kw, 5);
          if (s <= 0) return;
          hits.push({
            s, id: l.id, type: 'log',
            title: c.name || c.company,
            sub: `跟进记录 · ${l.d || ''}`,
            text: excerpt(l.x, kw),
            link: { route: 'crm', focus: { customerId: c.id, openTimeline: true } },
          });
        });
      });
      const top = hits.sort((a, b) => b.s - a.s).slice(0, LIMIT_PER_GROUP);
      if (top.length) groups.push({ key: 'log', label: '跟进记录', items: top });
    }

    const total = groups.reduce((n, g) => n + g.items.length, 0);
    ok(res, { q: kw, scope, groups, total });
  }));
}
