/**
 * 商业发票 / 装箱单：预览与导出。
 *
 * 与 PI、报价单同样的两个出口：
 *   GET /api/pis/:id/ci/preview     iframe 预览
 *   GET /api/pis/:id/ci/pdf         下载
 *   GET /api/pis/:id/pl/preview
 *   GET /api/pis/:id/pl/pdf
 *
 * 包装数据存在 pi.packing 上，没填的空字段由前端提示补，服务端不猜。
 */

import { db, touch } from '../db/index.js';
import { ok, fail, wrap } from '../lib/http.js';
import { piTotal, num } from '../lib/money.js';
import { commercialInvoiceHtml, packingListHtml } from '../services/pdf/shipdoc.js';
import { htmlToPdf, sendPdf } from '../services/pdf/render.js';

/** 包装字段：空值保持空，不用 0 冒充 */
const PACK_KEYS = ['cartons', 'gw', 'nw', 'cbm', 'hsCode', 'origin', 'marks', 'payment'];

function builder(req) {
  const pi = db().pis.find((x) => x.id === req.params.id);
  if (!pi) return { error: 'PI 不存在', code: 404 };
  const cust = db().customers.find((c) => c.id === pi.custId) || {};
  const seller = db().settings.seller || {};
  return { pi, cust, seller, total: piTotal(pi), packing: pi.packing || {} };
}

export function registerShipDocRoutes(app) {
  app.get('/api/pkg/keys', wrap((req, res) => ok(res, PACK_KEYS)));

  /** 读取/写入包装数据（空字符串表示"未填"，不要写成 0） */
  app.put('/api/pis/:id/packing', wrap((req, res) => {
    const pi = db().pis.find((x) => x.id === req.params.id);
    if (!pi) return fail(res, 404, 'PI 不存在');
    pi.packing ||= {};
    PACK_KEYS.forEach((k) => {
      if (!(k in (req.body || {}))) return;
      const raw = req.body[k];
      // 箱数/重量/体积是数值，其余是文本
      pi.packing[k] = ['cartons', 'gw', 'nw', 'cbm'].includes(k)
        ? (raw === '' || raw == null ? '' : num(raw))
        : String(raw ?? '');
    });
    touch();
    return ok(res, pi.packing);
  }));

  app.get('/api/pis/:id/packing', wrap((req, res) => {
    const pi = db().pis.find((x) => x.id === req.params.id);
    if (!pi) return fail(res, 404, 'PI 不存在');
    return ok(res, pi.packing || {});
  }));

  app.get('/api/pis/:id/ci/preview', wrap(async (req, res) => {
    const r = builder(req);
    if (r.error) return fail(res, r.code, r.error);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(commercialInvoiceHtml(r));
  }));

  app.get('/api/pis/:id/ci/pdf', wrap(async (req, res) => {
    const r = builder(req);
    if (r.error) return fail(res, r.code, r.error);
    const buf = await htmlToPdf(commercialInvoiceHtml(r));
    sendPdf(res, buf, `CI-${r.pi.no || 'invoice'}.pdf`);
  }));

  app.get('/api/pis/:id/pl/preview', wrap(async (req, res) => {
    const r = builder(req);
    if (r.error) return fail(res, r.code, r.error);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(packingListHtml(r));
  }));

  app.get('/api/pis/:id/pl/pdf', wrap(async (req, res) => {
    const r = builder(req);
    if (r.error) return fail(res, r.code, r.error);
    const buf = await htmlToPdf(packingListHtml(r));
    sendPdf(res, buf, `PL-${r.pi.no || 'packing'}.pdf`);
  }));
}
