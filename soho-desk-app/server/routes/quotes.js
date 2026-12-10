/**
 * 报价记录：留档 / 修改 / 删除，以及给客户看的报价单。
 *
 * 报价单只有一份版式（services/pdf/quotation.js）：
 * - GET /:id/preview 直接把这份 HTML 返给页面，弹窗里用 iframe 预览
 * - GET /:id/pdf     把同一份 HTML 交给 Chrome 渲染成 .pdf 下载
 * 预览与下载同源，不会出现「预览好看、导出变形」。
 */

import { db, uid, touch } from '../db/index.js';
import { ok, fail, wrap } from '../lib/http.js';
import { num, rateOf } from '../lib/money.js';
import { today, nowStamp } from '../lib/time.js';
import { labelsFor, sheetPayload, resolveQuoteLang } from '../services/quoteSheet.js';
import { quotationHtml } from '../services/pdf/quotation.js';
import { htmlToPdf, sendPdf } from '../services/pdf/render.js';

/** QT-20261210-01：当天第几条报价 */
function nextQuoteNo() {
  const day = today();
  const n = db().quotes.filter((q) => String(q.date || '').slice(0, 10) === day).length + 1;
  return `QT-${day.replace(/-/g, '')}-${String(n).padStart(2, '0')}`;
}

/** 明细归一化：允许只传 product/price/qty 的老写法 */
function readItems(b) {
  const src = Array.isArray(b.items) && b.items.length
    ? b.items
    : [{ d: b.product, q: b.qty, u: b.price }];
  return src
    .filter((i) => i && (i.d || num(i.q) || num(i.u)))
    .map((i) => ({ d: String(i.d || '未命名'), q: num(i.q), u: num(i.u) }));
}

export function registerQuoteRoutes(app) {
  app.post('/api/quotes', wrap((req, res) => {
    const b = req.body || {};
    const items = readItems(b);
    if (!items.length) return fail(res, 400, '至少填写一行明细');
    const q = {
      id: uid('q'),
      no: b.no || nextQuoteNo(),
      custId: b.custId || '',
      lang: b.lang || '',
      cur: b.cur || 'USD',
      items,
      // 首行镜像成标量，供记录表的紧凑展示与旧接口兼容
      product: items[0].d,
      qty: items[0].q,
      price: items[0].u,
      cnyBase: num(b.cnyBase),
      rate: num(b.rate) || rateOf(db().rates, b.cur),
      date: b.date || nowStamp(),
      valid: num(b.valid) || 15,
      incoterm: b.incoterm || 'FOB',
      payment: b.payment || '',
      delivery: b.delivery || '',
      notes: b.notes || '',
      owner: b.owner || db().owner,
    };
    db().quotes.push(q);
    touch();
    return ok(res, q);
  }));

  app.put('/api/quotes/:id', wrap((req, res) => {
    const q = db().quotes.find((x) => x.id === req.params.id);
    if (!q) return fail(res, 404, '报价不存在');
    const b = req.body || {};
    ['no', 'custId', 'lang', 'cur', 'date', 'incoterm', 'payment', 'delivery', 'notes'].forEach((k) => {
      if (k in b) q[k] = b[k];
    });
    if ('valid' in b) q.valid = num(b.valid) || 15;
    if (Array.isArray(b.items)) {
      const items = readItems(b);
      if (!items.length) return fail(res, 400, '至少填写一行明细');
      q.items = items;
      q.product = items[0].d;
      q.qty = items[0].q;
      q.price = items[0].u;
    }
    touch();
    return ok(res, q);
  }));

  /** 报价单打印数据：语种可显式指定，否则按客户国家 / 会话语种推断 */
  app.get('/api/quotes/:id/sheet', wrap(async (req, res) => {
    const r = await buildSheet(req);
    if (r.error) return fail(res, r.code, r.error);
    if (r.reason) r.payload.labelsReason = r.reason;
    return ok(res, r.payload);
  }));

  /** 同一份报价单的 HTML（弹窗预览用；iframe 不能带 Authorization 头，所以 token 走查询串） */
  app.get('/api/quotes/:id/preview', wrap(async (req, res) => {
    const r = await buildSheet(req);
    if (r.error) return fail(res, r.code, r.error);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(quotationHtml(r.payload));
  }));

  /** 导出 PDF：文件名带单号与语种，方便客户在邮箱里分辨 */
  app.get('/api/quotes/:id/pdf', wrap(async (req, res) => {
    const r = await buildSheet(req);
    if (r.error) return fail(res, r.code, r.error);
    const buf = await htmlToPdf(quotationHtml(r.payload));
    sendPdf(res, buf, `${r.payload.quote.no || 'quotation'}-${r.payload.lang || 'en'}.pdf`);
  }));

  app.delete('/api/quotes/:id', wrap((req, res) => {
    db().quotes = db().quotes.filter((q) => q.id !== req.params.id);
    touch();
    ok(res, { deleted: req.params.id });
  }));
}

/** 取报价 + 解析语种 + 取文案，三个出口（sheet / preview / pdf）共用 */
async function buildSheet(req) {
  const q = db().quotes.find((x) => x.id === req.params.id);
  if (!q) return { error: '报价不存在', code: 404 };
  const lang = req.query.lang || resolveQuoteLang(q);
  const { labels, source, reason } = await labelsFor(lang);
  return { payload: sheetPayload(q, { lang, labels, source }), reason };
}
