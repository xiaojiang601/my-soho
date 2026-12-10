/**
 * 形式发票（PI）的 PDF 版式。字段与页面上的 PI 一致。
 *
 * 抬头与栏目名按客户语种输出（labels 由 services/piLabels.js 组装，缺键退回英文），
 * 条款正文一律用录入原文，不改写字面。
 */

import { esc, money, or, htmlDoc } from './doc.js';
import { logoImgTag } from '../logo.js';
import { PI_EN, payTermsOf } from '../piLabels.js';

const CSS = `
.pi-hd{display:flex;justify-content:space-between;gap:24px;align-items:flex-start}
.pi-block{font-size:11.5px;line-height:1.7;color:#3b4652;max-width:60%}
.pi-block b{display:block;font-size:10px;letter-spacing:.6px;text-transform:uppercase;color:#6b7684;margin-bottom:3px}
.pi-meta{font-size:11.5px;line-height:1.85;white-space:nowrap;text-align:end}
.pi-meta span{color:#6b7684;margin-inline-end:8px}
.pi-body{margin-top:14px;padding-top:10px;border-top:1px solid #d8dee6}
.pi-tbl{margin-top:12px}
.pi-tbl .c-no{width:32px;text-align:center;color:#6b7684}
.pi-terms{margin-top:12px;font-size:11.5px;line-height:1.9;color:#3b4652}
.pi-terms b{color:#14202c}
.pi-sign{display:flex;justify-content:space-between;gap:24px;margin-top:36px;font-size:11px;color:#3b4652}
.pi-foot{margin-top:14px;font-size:10px;color:#8b96a3;text-align:center}
`;

/**
 * @param {{pi:object, cust:object, seller:object, total:number, labels?:object, dir?:string}} data
 */
export function piHtml({ pi, cust = {}, seller = {}, total = 0, labels = {}, dir = 'ltr' }) {
  const L = { ...PI_EN, ...labels };
  const cur = pi.cur || 'USD';
  const items = (pi.items || []).map((it, i) => `
      <tr>
        <td class="c-no">${i + 1}</td>
        <td dir="auto">${esc(it.d || '未命名')}</td>
        <td class="right">${esc(it.q)}</td>
        <td class="right">${esc(money(it.u, cur))}</td>
        <td class="right">${esc(money((Number(it.q) || 0) * (Number(it.u) || 0), cur))}</td>
      </tr>`).join('');

  const payTerms = payTermsOf(L, pi.deposit);

  const sellerLine = seller.name
    ? `<b>${esc(L.seller)}</b><span dir="auto">${esc(seller.name)}${seller.address ? `<br>${esc(seller.address)}` : ''}${seller.tel ? `<br>Tel: ${esc(seller.tel)}` : ''}${seller.email ? `<br>${esc(seller.email)}` : ''}</span>`
    : `<b>${esc(L.seller)}</b><span class="miss">（请在 设置 → 公司信息 填写卖方信息）</span>`;

  const bankLine = seller.bank
    ? esc(seller.bank)
    : '<span class="miss">（在 设置 → 公司信息 填写银行信息后自动带出）</span>';

  return htmlDoc({
    title: `${L.piTitle} ${pi.no || ''}`.trim(),
    dir,
    css: CSS,
    body: `
<div class="doc-top">
  ${logoImgTag()}
  <h1>${esc(L.piTitle)}</h1>
</div>

<div class="pi-hd">
  <div class="pi-block">${sellerLine}</div>
  <div class="pi-meta">
    <div><span>${esc(L.piNo)}</span><b>${esc(or(pi.no))}</b></div>
    <div><span>${esc(L.date)}</span>${esc(or(pi.date))}</div>
    <div><span>${esc(L.currency)}</span>${esc(cur)}</div>
    <div><span>${esc(L.incoterm)}</span>${esc(or(pi.incoterm))}</div>
  </div>
</div>

<div class="pi-body pi-block">
  <b>${esc(L.buyer)}</b>
  <span dir="auto">${esc(or(cust.company))}<br>
  ${esc(or(cust.name, ''))}${cust.email ? ` · ${esc(cust.email)}` : ''}<br>
  ${esc([cust.city, cust.country].filter(Boolean).join(', ') || '—')}</span>
</div>

<table class="pi-tbl">
  <thead>
    <tr>
      <th class="c-no">${esc(L.colNo)}</th>
      <th>${esc(L.colDesc)}</th>
      <th class="right">${esc(L.colQty)}</th>
      <th class="right">${esc(L.colUnit)}</th>
      <th class="right">${esc(L.colAmount)}</th>
    </tr>
  </thead>
  <tbody>${items}
    <tr>
      <td colspan="4" class="right"><b>${esc(L.total)}</b></td>
      <td class="right"><b>${esc(money(total, cur))}</b></td>
    </tr>
  </tbody>
</table>

<div class="pi-terms">
  <div><b>${esc(L.payment)}:</b> <span dir="auto">${esc(payTerms)}</span></div>
  <div><b>${esc(L.delivery)}:</b> <span dir="auto">${esc(or(pi.ship, L.tbc))}</span></div>
  ${pi.notes ? `<div><b>${esc(L.remarks)}:</b> <span dir="auto">${esc(pi.notes)}</span></div>` : ''}
  <div><b>${esc(L.bank)}:&nbsp;</b><span dir="auto">${bankLine}</span></div>
</div>

<div class="pi-sign">
  <div>${esc(L.buyerConfirm)}</div>
  <div>${esc(L.sellerSign)}</div>
</div>

<div class="pi-foot">${esc(seller.name || '')}${seller.email ? ' · ' + esc(seller.email) : ''}</div>
`,
  });
}
