/**
 * 商业发票（Commercial Invoice）与装箱单（Packing List）的 PDF 版式。
 *
 * 与 PI 的区别——这是给海关、船公司、银行看的法定单据，所以：
 *  - 全英文（对外贸易单证的通用做法，不按客户语种翻译，避免与报关资料不一致）
 *  - 必须有 HS 编码、原产国、毛净重、体积、箱数
 *  - 装箱单不含价格，发票不含包装细节；两份单据的总箱数/总重量必须能对上
 *  - 数据全部来自 PI + 客户档案，不手工重录，从源头上避免两份单据打架
 *  - 收货人 / 通知方 / 唛头 / HS / 付款条件 / 目的港：PI 没填就用客户档案
 *    的「单证默认值」（客户表单里承诺自动带入的那一组），仍缺才显示 —
 */

import { esc, money, or, htmlDoc } from './doc.js';
import { logoImgTag } from '../logo.js';

const CSS = `
.ci-hd{display:flex;justify-content:space-between;gap:24px;align-items:flex-start;margin-bottom:10px}
.ci-block{font-size:11.5px;line-height:1.7;color:#3b4652;max-width:58%}
.ci-block b{display:block;font-size:10px;letter-spacing:.6px;text-transform:uppercase;color:#6b7684;margin-bottom:3px}
.ci-meta{font-size:11.5px;line-height:1.85;white-space:nowrap;text-align:end}
.ci-meta span{color:#6b7684;margin-inline-end:8px}
.ci-parties{display:flex;gap:20px;margin-top:10px;padding-top:9px;border-top:1px solid #d8dee6}
.ci-parties > div{flex:1;font-size:11.5px;line-height:1.7;color:#3b4652}
.ci-parties b{display:block;font-size:10px;letter-spacing:.6px;text-transform:uppercase;color:#6b7684;margin-bottom:3px}
.ci-tbl{margin-top:12px}
.ci-tbl .c-no{width:30px;text-align:center;color:#6b7684}
.ci-tbl .c-c{text-align:center;white-space:nowrap}
.ci-tot{font-weight:600}
.ci-terms{margin-top:12px;font-size:11px;line-height:1.9;color:#3b4652;display:flex;gap:24px}
.ci-terms > div{flex:1}
.ci-terms b{color:#14202c}
.ci-sign{margin-top:34px;font-size:11px;color:#3b4652}
.ci-foot{margin-top:16px;font-size:10px;color:#8b96a3;text-align:center}
.ci-warn{margin-top:10px;padding:7px 10px;background:#fff8e8;border:1px solid #f0dca8;color:#8a6100;font-size:10.5px;line-height:1.6}
`;

/** 包装字段的空值提醒：单据上缺这些，报关会被退 */
function missingWarn(pk) {
  const miss = [];
  if (!pk.cartons) miss.push('箱数');
  if (!pk.gw) miss.push('毛重');
  if (!pk.nw) miss.push('净重');
  if (!pk.hsCode) miss.push('HS 编码');
  if (!miss.length) return '';
  return `<div class="ci-warn">以下字段为空，报关或银行审单可能被退：${miss.join('、')}。请在 PI 的「包装与单证」里补齐。</div>`;
}

/**
 * 发货人 / 收货人 / 通知方。
 * 收货人优先用客户档案里可整段粘贴的「Consignee 默认值」（含完整地址），
 * 没录才退回公司名 + 城市 + 国家的拼接；通知方默认值/留空 → SAME AS CONSIGNEE。
 * CI 与 PL 都展示——报关和银行审单都要核对这两项。
 */
function partiesBlock(seller, cust, consignee, notify) {
  const c = cust?.doc || {};
  const cons = consignee || c.consignee || [cust?.company, cust?.city, cust?.country].filter(Boolean).join(', ');
  const notifyText = notify || c.notify || 'SAME AS CONSIGNEE';
  return `
<div class="ci-parties">
  <div>
    <b>Shipper / Exporter</b>
    <span dir="auto">${esc(or(seller.name))}<br>${esc(seller.address || '')}${seller.tel ? `<br>Tel: ${esc(seller.tel)}` : ''}</span>
  </div>
  <div>
    <b>Consignee</b>
    <span dir="auto">${esc(or(cons))}</span>
  </div>
  <div>
    <b>Notify Party</b>
    <span dir="auto">${esc(or(notifyText, 'SAME AS CONSIGNEE'))}</span>
  </div>
</div>`;
}

/** 唛头模板里的 {n} 换成实际总箱数；箱数没填就保留占位（missingWarn 会提示补箱数），不编造 */
function expandMarks(marks, cartons) {
  const s = String(marks || '');
  if (!s.includes('{n}')) return s;
  return cartons ? s.split('{n}').join(String(cartons)) : s;
}

/**
 * 把客户档案「单证默认值」叠进包装数据：PI /本单留空的字段自动带入。
 * 返回新的 pk 不改动原 packing；缺省提醒也按兜底后的值判断。
 */
function withDocDefaults(pi, cust, packing) {
  const doc = cust?.doc || {};
  const sd = pi?.shipDoc || {};
  const pk = { ...(packing || {}) };
  if (!String(pk.hsCode || '').trim()) pk.hsCode = doc.hsCode || '';
  if (!String(pk.payment || '').trim()) pk.payment = sd.payment || doc.payment || '';
  if (!String(pk.marks || '').trim()) pk.marks = doc.marks || '';
  pk.marks = expandMarks(pk.marks, pk.cartons);
  return pk;
}

/**
 * 商业发票
 * @param {{pi:object, cust:object, seller:object, total:number, packing:object}} data
 */
export function commercialInvoiceHtml({ pi, cust = {}, seller = {}, total = 0, packing = {} }) {
  const cur = pi.cur || 'USD';
  const sd = pi.shipDoc || {};
  const pk = withDocDefaults(pi, cust, packing);

  const rows = (pi.items || []).map((it, i) => `
      <tr>
        <td class="c-no">${i + 1}</td>
        <td dir="auto">${esc(it.d || 'UNNAMED')}</td>
        <td class="c-c">${esc(pk.hsCode || '—')}</td>
        <td class="c-c">${esc(it.q)}</td>
        <td class="c-c">${esc(or(it.unit, 'PCS'))}</td>
        <td class="right">${esc(money(it.u, cur))}</td>
        <td class="right">${esc(money((Number(it.q) || 0) * (Number(it.u) || 0), cur))}</td>
      </tr>`).join('');

  return htmlDoc({
    title: `COMMERCIAL INVOICE ${pi.no || ''}`.trim(),
    css: CSS,
    body: `
<div class="doc-top">
  ${logoImgTag()}
  <h1>COMMERCIAL INVOICE</h1>
</div>

<div class="ci-hd">
  <div class="ci-block">
    <b>Invoice No. / Date</b>
    <span>${esc(or(pi.no))} &nbsp;·&nbsp; ${esc(or(pi.date))}</span>
  </div>
  <div class="ci-meta">
    <div><span>Invoice No.</span><b>${esc(or(pi.no))}</b></div>
    <div><span>Date</span>${esc(or(pi.date))}</div>
    <div><span>Payment Terms</span>${esc(or(pk.payment, 'T/T'))}</div>
    <div><span>Incoterm</span>${esc(or(pi.incoterm))}</div>
  </div>
</div>

${partiesBlock(seller, cust)}

<table class="ci-tbl">
  <thead>
    <tr>
      <th class="c-no">No.</th>
      <th>Description of Goods</th>
      <th class="c-c">HS Code</th>
      <th class="c-c">Qty</th>
      <th class="c-c">Unit</th>
      <th class="right">Unit Price</th>
      <th class="right">Amount</th>
    </tr>
  </thead>
  <tbody>
    ${rows}
    <tr class="ci-tot">
      <td colspan="6" class="right">TOTAL</td>
      <td class="right">${esc(money(total, cur))}</td>
    </tr>
  </tbody>
</table>

${missingWarn(pk)}

<div class="ci-terms">
  <div>
    <b>Country of Origin</b> ${esc(or(pk.origin, 'CHINA'))}<br>
    <b>Port of Loading</b> ${esc(or(sd.portLoading, '—'))}<br>
    <b>Port of Discharge</b> ${esc(or(sd.portDischarge || cust.doc?.port, '—'))}<br>
    <b>Vessel / Voyage</b> ${esc(or(sd.vessel, '—'))}<br>
    <b>B/L No.</b> ${esc(or(sd.blNo, '—'))}
  </div>
  <div>
    <b>Total Packages</b> ${esc(or(pk.cartons, '—'))} CARTONS<br>
    <b>Gross Weight</b> ${esc(or(pk.gw, '—'))} KGS<br>
    <b>Net Weight</b> ${esc(or(pk.nw, '—'))} KGS<br>
    <b>Measurement</b> ${esc(or(pk.cbm, '—'))} CBM<br>
    <b>Shipping Marks</b> ${esc(or(pk.marks, 'N/M'))}
  </div>
</div>

<div class="ci-sign">
  <div>We hereby certify that the information above is true and correct.</div>
</div>
<div class="ci-foot">${esc(seller.name || '')}${seller.tel ? ` · ${esc(seller.tel)}` : ''}${seller.email ? ` · ${esc(seller.email)}` : ''}</div>
`,
  });
}

/**
 * 装箱单
 * @param {{pi:object, cust:object, seller:object, packing:object}} data
 */
export function packingListHtml({ pi, cust = {}, seller = {}, packing = {} }) {
  const pk = withDocDefaults(pi, cust, packing);

  // 逐行分箱：有每箱数量就按行拆，否则把总箱数放在合计行，避免编造数据
  const rows = (pi.items || []).map((it, i) => `
      <tr>
        <td class="c-no">${i + 1}</td>
        <td dir="auto">${esc(it.d || 'UNNAMED')}</td>
        <td class="c-c">${esc(it.q)}</td>
        <td class="c-c">${esc(or(pk.cartons, '—'))}</td>
        <td class="c-c">${esc(or(it.unitWeight, '—'))}</td>
        <td class="c-c">${esc(or(it.qtyPerCarton, '—'))}</td>
      </tr>`).join('');

  return htmlDoc({
    title: `PACKING LIST ${pi.no || ''}`.trim(),
    css: CSS,
    body: `
<div class="doc-top">
  ${logoImgTag()}
  <h1>PACKING LIST</h1>
</div>

<div class="ci-hd">
  <div class="ci-block">
    <b>Invoice No. / Date</b>
    <span>${esc(or(pi.no))} &nbsp;·&nbsp; ${esc(or(pi.date))}</span>
  </div>
  <div class="ci-meta">
    <div><span>Invoice No.</span><b>${esc(or(pi.no))}</b></div>
    <div><span>Date</span>${esc(or(pi.date))}</div>
    <div><span>Incoterm</span>${esc(or(pi.incoterm))}</div>
  </div>
</div>

${partiesBlock(seller, cust)}

<table class="ci-tbl">
  <thead>
    <tr>
      <th class="c-no">No.</th>
      <th>Description of Goods</th>
      <th class="c-c">Qty (PCS)</th>
      <th class="c-c">Cartons</th>
      <th class="c-c">N.W. / CTN</th>
      <th class="c-c">PCS / CTN</th>
    </tr>
  </thead>
  <tbody>
    ${rows}
    <tr class="ci-tot">
      <td colspan="3" class="right">TOTAL</td>
      <td class="c-c">${esc(or(pk.cartons, '—'))}</td>
      <td colspan="2" class="c-c">${esc(or(pk.gw, '—'))} KGS G.W.</td>
    </tr>
  </tbody>
</table>

${missingWarn(pk)}

<div class="ci-terms">
  <div>
    <b>Total Cartons</b> ${esc(or(pk.cartons, '—'))}<br>
    <b>Gross Weight</b> ${esc(or(pk.gw, '—'))} KGS<br>
    <b>Net Weight</b> ${esc(or(pk.nw, '—'))} KGS<br>
    <b>Measurement</b> ${esc(or(pk.cbm, '—'))} CBM
  </div>
  <div>
    <b>Shipping Marks</b><br>
    <span style="white-space:pre-wrap" dir="auto">${esc(or(pk.marks, 'N/M'))}</span>
  </div>
</div>

<div class="ci-sign">
  <div>${esc(seller.name || '')}<br>Authorized Signature: ____________________</div>
</div>
`,
  });
}
