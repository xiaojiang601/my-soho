/**
 * 报价单（Quotation）的 PDF 版式。
 * 固定文案全部来自 payload.labels（服务端已按语种给好），条款正文用录入原文；
 * payload.dir === 'rtl' 时整页从右往左排。
 */

import { esc, money, or, htmlDoc } from './doc.js';
import { logoImgTag } from '../logo.js';

const CSS = `
.q-hd{display:flex;justify-content:space-between;gap:24px;align-items:flex-start}
.q-block{font-size:11.5px;line-height:1.75;color:#3b4652;max-width:62%}
.q-block b{display:block;font-size:10px;letter-spacing:.6px;text-transform:uppercase;color:#6b7684;margin-bottom:3px}
.q-meta{font-size:11.5px;line-height:1.9;white-space:nowrap;text-align:end}
.q-meta span{color:#6b7684;margin-inline-end:8px}
.q-buyer{margin-top:12px;padding-top:9px;border-top:1px solid #d8dee6}
.q-tbl{margin-top:12px}
.q-tbl .c-no{width:34px;text-align:center;color:#6b7684}
.q-tbl .c-r{text-align:end;white-space:nowrap}
.q-terms{margin-top:12px;font-size:11.5px;line-height:1.95;color:#3b4652}
.q-terms b{color:#14202c}
.q-sign{display:flex;justify-content:space-between;gap:24px;margin-top:32px;font-size:11px;color:#3b4652}
`;

/** @param {object} p sheetPayload() 的返回值 */
export function quotationHtml(p) {
  const L = p.labels || {};
  const s = p.seller || {};
  const b = p.buyer || {};
  const q = p.quote || {};
  const cur = p.cur || 'USD';

  const payment = q.payment || L.payDefault || '';
  const delivery = q.delivery || L.deliveryDefault || '';
  const remarks = q.notes || String(L.noteDefault || '').replace('{n}', q.valid);
  const validUntil = [L.validUntil, p.validUntil].filter(Boolean).join(' ');

  const sellerLine = s.name
    ? `<b>${esc(L.seller || 'Seller')}</b><span dir="auto">${esc(s.name)}${s.address ? `<br>${esc(s.address)}` : ''}${s.tel ? `<br>Tel: ${esc(s.tel)}` : ''}${s.email ? `<br>${esc(s.email)}` : ''}</span>`
    : `<b>${esc(L.seller || 'Seller')}</b><span class="miss">（请在 设置 → 公司信息 填写卖方信息）</span>`;

  const rows = (p.items || []).map((it, i) => `
      <tr>
        <td class="c-no">${i + 1}</td>
        <td dir="auto">${esc(it.d || '未命名')}</td>
        <td class="c-r">${esc(it.q)}</td>
        <td class="c-r">${esc(money(it.u, cur))}</td>
        <td class="c-r">${esc(money(it.amount, cur))}</td>
      </tr>`).join('');

  return htmlDoc({
    title: `${L.title || 'QUOTATION'} ${q.no || ''}`.trim(),
    dir: p.dir,
    css: CSS,
    body: `
<div class="doc-top">
  ${logoImgTag()}
  <h1>${esc(L.title || 'QUOTATION')}</h1>
</div>

<div class="q-hd">
  <div class="q-block">${sellerLine}</div>
  <div class="q-meta">
    <div><span>${esc(L.no || 'No.')}</span><b>${esc(or(q.no))}</b></div>
    <div><span>${esc(L.date || 'Date')}</span>${esc(or(q.date))}</div>
    <div><span>${esc(L.currency || 'Currency')}</span>${esc(cur)}</div>
    <div><span>${esc(L.incoterm || 'Incoterm')}</span>${esc(or(q.incoterm))}</div>
    <div><span>${esc(L.validUntil || 'Valid until')}</span>${esc(or(p.validUntil))}</div>
  </div>
</div>

<div class="q-block q-buyer">
  <b>${esc(L.buyer || 'Buyer')}</b>
  <span dir="auto">${esc(or(b.company))}<br>
  ${b.name ? `${esc(b.name)}${b.email ? ` · ${esc(b.email)}` : ''}<br>` : ''}
  ${esc([b.city, b.country].filter(Boolean).join(', ') || '—')}</span>
</div>

<table class="q-tbl">
  <thead>
    <tr>
      <th class="c-no">${esc(L.colNo || 'No.')}</th>
      <th>${esc(L.colDesc || 'Description')}</th>
      <th class="c-r">${esc(L.colQty || 'Qty')}</th>
      <th class="c-r">${esc(L.colUnit || 'Unit Price')}</th>
      <th class="c-r">${esc(L.colAmount || 'Amount')}</th>
    </tr>
  </thead>
  <tbody>${rows}
    <tr>
      <td colspan="4" class="c-r"><b>${esc(L.total || 'Total')}</b></td>
      <td class="c-r"><b>${esc(money(p.total, cur))}</b></td>
    </tr>
  </tbody>
</table>

<div class="q-terms">
  <div><b>${esc(L.validity || 'Validity')}:</b> ${esc(q.valid)} ${esc(L.days || 'days')} · ${esc(validUntil)}</div>
  <div><b>${esc(L.payment || 'Payment terms')}:</b> <span dir="auto">${esc(payment)}</span></div>
  <div><b>${esc(L.delivery || 'Delivery time')}:</b> <span dir="auto">${esc(delivery)}</span></div>
  ${remarks ? `<div><b>${esc(L.remarks || 'Remarks')}:</b> <span dir="auto">${esc(remarks)}</span></div>` : ''}
  <div><b>${esc(L.bank || 'Bank details')}:</b> <span dir="auto">${s.bank ? esc(s.bank) : '<span class="miss">（在 设置 → 公司信息 填写后自动带出）</span>'}</span></div>
</div>

<div class="q-sign">
  <div>${esc(L.buyerConfirm || 'Buyer confirmation: ____________________')}</div>
  <div>${esc(L.sellerSign || 'Authorized signature: ____________________')}</div>
</div>
`,
  });
}
