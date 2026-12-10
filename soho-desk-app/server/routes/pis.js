/** 形式发票（PI）与收款登记 */

import { db, uid, touch } from '../db/index.js';
import { ok, fail, wrap } from '../lib/http.js';
import { num, piTotal, piPaid, payStatus, rateOf } from '../lib/money.js';
import { today } from '../lib/time.js';
import { piHtml } from '../services/pdf/pi.js';
import { piLabelsFor } from '../services/piLabels.js';
import { langLabel } from '../services/lang.js';
import { resolveDocLang, dirOf } from '../services/quoteSheet.js';
import { htmlToPdf, sendPdf } from '../services/pdf/render.js';
import { MILESTONE_KEYS } from '../db/migrate.js';
import { atOf, stampFor } from '../services/timeline.js';

/** 新 PI 的执行节点：全部为空，等业务推进时逐个打点 */
const emptyMilestones = () => MILESTONE_KEYS.map((m) => ({ key: m.key, date: '', note: '' }));

export function registerPiRoutes(app) {
  app.post('/api/pis', wrap((req, res) => {
    const b = req.body || {};
    const items = (b.items || []).filter((i) => i.d || num(i.q) || num(i.u));
    if (!items.length) return fail(res, 400, '至少填写一行明细');
    const p = {
      id: uid('p'), receipts: [], owner: b.owner || db().owner, createdAt: stampFor(b.date || today()).at,
      no: b.no || `PI-${today().replace(/-/g, '')}-${String(db().pis.length + 1).padStart(2, '0')}`,
      custId: b.custId || '', date: b.date || today(),
      lang: b.lang || '',
      cur: b.cur || 'USD', incoterm: b.incoterm || 'FOB', deposit: num(b.deposit),
      ship: b.ship || '', order: b.order || '待确认', notes: b.notes || '',
      items: items.map((i) => ({ d: i.d || '未命名', q: num(i.q), u: num(i.u) })),
      milestones: emptyMilestones(),
      cost: { purchase: 0, freight: 0, insurance: 0, customs: 0, bank: 0, commission: 0, note: '' },
      shipDoc: { blNo: '', vessel: '', container: '', customsNo: '', portLoading: '', portDischarge: '' },
      packing: { cartons: '', gw: '', nw: '', cbm: '', hsCode: '', origin: 'CHINA', marks: '', payment: '' },
      attachments: [],
    };
    // 开单即视为「订单确认」已发生，这是唯一自动打点的节点
    p.milestones[0].date = p.date;
    db().pis.push(p);
    touch();
    return ok(res, p);
  }));

  app.put('/api/pis/:id', wrap((req, res) => {
    const p = db().pis.find((x) => x.id === req.params.id);
    if (!p) return fail(res, 404, 'PI 不存在');
    const allow = ['no', 'custId', 'lang', 'date', 'cur', 'incoterm', 'deposit', 'ship', 'order', 'notes'];
    allow.forEach((k) => { if (k in req.body) p[k] = k === 'deposit' ? num(req.body[k]) : req.body[k]; });
    if (Array.isArray(req.body.items)) {
      p.items = req.body.items
        .filter((i) => i.d || num(i.q) || num(i.u))
        .map((i) => ({
          d: i.d || '未命名', q: num(i.q), u: num(i.u),
          // 装箱单用的逐行包装信息，留空表示按整票统计
          unit: i.unit || '', hsn: i.hsn || '',
        }));
    }
    touch();
    return ok(res, p);
  }));

  app.delete('/api/pis/:id', wrap((req, res) => {
    db().pis = db().pis.filter((p) => p.id !== req.params.id);
    touch();
    ok(res, { deleted: req.params.id });
  }));

  /** 预览数据：实际语种与文案来源，供弹窗展示 */
  app.get('/api/pis/:id/sheet', wrap(async (req, res) => {
    const r = await buildPiDoc(req);
    if (r.error) return fail(res, r.code, r.error);
    return ok(res, {
      lang: r.lang,
      langLabel: langLabel(r.lang) || r.lang,
      labelsSource: r.source,
      labelsReason: r.reason,
    });
  }));

  /** 与导出同源的 HTML：iframe 直接预览；点导出时才交给 Chrome 渲染成 PDF */
  app.get('/api/pis/:id/preview', wrap(async (req, res) => {
    const r = await buildPiDoc(req);
    if (r.error) return fail(res, r.code, r.error);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(r.html);
  }));

  /**
   * 导出 PDF：直接下发 .pdf 文件，客户拿到就能存/转发，不再经过浏览器打印。
   * 抬头语种：pi.lang（页面可指定） > 该客户会话语种 > 客户国家推断 > 英文。
   * 返回头带 x-doc-lang，页面据此提示实际用了哪个语种。
   */
  app.get('/api/pis/:id/pdf', wrap(async (req, res) => {
    const r = await buildPiDoc(req);
    if (r.error) return fail(res, r.code, r.error);
    res.setHeader('x-doc-lang', r.lang);
    if (r.reason) res.setHeader('x-doc-note', encodeURIComponent(r.reason));
    const buf = await htmlToPdf(r.html);
    sendPdf(res, buf, `${r.pi.no || 'PI'}-${r.lang}.pdf`);
  }));

  /** 登记一笔到账：付款状态由收款记录推导，付清后自动推进到「待发货」 */
  app.post('/api/pis/:id/receipts', wrap((req, res) => {
    const p = db().pis.find((x) => x.id === req.params.id);
    if (!p) return fail(res, 404, 'PI 不存在');
    const a = num(req.body?.a);
    if (!(a > 0)) return fail(res, 400, '收款金额需大于 0');
    p.receipts ||= [];
    const raw = String(req.body.d || '');
    const d = raw.slice(0, 10) || today();
    const stamp = raw.slice(11, 19);
    p.receipts.push({ d, a, at: stamp ? atOf(d, stamp) : stampFor(d).at });
    const st = payStatus(p);
    if (st === '已付清' && p.order !== '已完成') p.order = '待发货';
    touch();
    return ok(res, { pi: p, status: st, over: piPaid(p) - piTotal(p) });
  }));
}

/** 取 PI + 解析语种 + 生成 HTML；sheet / preview / pdf 三个出口共用 */
async function buildPiDoc(req) {
  const pi = db().pis.find((x) => x.id === req.params.id);
  if (!pi) return { error: 'PI 不存在', code: 404 };
  const cust = db().customers.find((c) => c.id === pi.custId) || {};
  const seller = db().settings.seller || {};
  const lang = String(req.query.lang || resolveDocLang({ lang: pi.lang, custId: pi.custId })).toLowerCase();
  const { labels, source, reason } = await piLabelsFor(lang);
  const html = piHtml({ pi, cust, seller, total: piTotal(pi), labels, dir: dirOf(lang) });
  return { pi, lang, source, reason, html };
}
