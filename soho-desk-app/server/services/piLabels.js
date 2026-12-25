/**
 * 形式发票（PI）的固定文案。
 *
 * 栏目名（卖方/买方/品名/数量/单价/金额/付款方式…）与报价单是同一批商务用词，
 * 所以直接复用 quoteSheet.js 里人工校对过的那 8 种内置字典，这里只补 PI 专属的几条：
 * 抬头、单号栏名、「待确认」、以及两套标准付款条款。
 *
 * 内置表没有的语种：报价单那套照旧由 labelsFor 处理（模型译一次就缓存），
 * PI 专属的这几条另存一份缓存（db.piLabels），只多一次极短的调用。
 * 拿不到就退回英文，并在导出前一并提示，不会输出半截译文。
 */

import { db, save } from '../db/index.js';
import { chat } from './llm.js';
import { langLabel } from './lang.js';
import { labelsFor } from './quoteSheet.js';

/** PI 专属键 */
const PI_KEYS = ['piTitle', 'piNo', 'tbc', 'payDeposit', 'payFull'];

/** 英文基准（也用作模型兜底失败时的退回值） */
export const PI_EN = {
  piTitle: 'PROFORMA INVOICE',
  piNo: 'PI No.',
  tbc: 'to be confirmed',
  payDeposit: '{n}% T/T in advance, balance before shipment.',
  payFull: '100% T/T before shipment.',
};

const PI_DICT = {
  en: PI_EN,

  zh: {
    piTitle: '形式发票',
    piNo: 'PI 号',
    tbc: '待确认',
    payDeposit: '预付 {n}% T/T 定金，余款发货前付清。',
    payFull: '发货前 100% T/T 付清。',
  },

  es: {
    piTitle: 'FACTURA PROFORMA',
    piNo: 'N.º de PI',
    tbc: 'por confirmar',
    payDeposit: '{n}% T/T como anticipo, saldo antes del embarque.',
    payFull: '100% T/T antes del embarque.',
  },

  pt: {
    piTitle: 'FATURA PROFORMA',
    piNo: 'N.º da PI',
    tbc: 'a confirmar',
    payDeposit: '{n}% T/T como sinal, saldo antes do embarque.',
    payFull: '100% T/T antes do embarque.',
  },

  fr: {
    piTitle: 'FACTURE PROFORMA',
    piNo: 'N° de PI',
    tbc: 'à confirmer',
    payDeposit: '{n} % par virement à la commande, solde avant expédition.',
    payFull: '100 % par virement avant expédition.',
  },

  de: {
    piTitle: 'PROFORMA-RECHNUNG',
    piNo: 'PI-Nr.',
    tbc: 'noch zu bestätigen',
    payDeposit: '{n} % Anzahlung per T/T, Restbetrag vor Versand.',
    payFull: '100 % per T/T vor Versand.',
  },

  ru: {
    piTitle: 'ПРОФОРМА-ИНВОЙС',
    piNo: '№ PI',
    tbc: 'уточняется',
    payDeposit: '{n}% предоплата по T/T, остаток до отгрузки.',
    payFull: '100% по T/T до отгрузки.',
  },

  ar: {
    piTitle: 'فاتورة مبدئية',
    piNo: 'رقم الفاتورة',
    tbc: 'قيد التأكيد',
    payDeposit: 'دفعة مقدمة {n}% بالتحويل البنكي، والباقي قبل الشحن.',
    payFull: '100% بالتحويل البنكي قبل الشحن.',
  },
};

/**
 * PI 的完整文案表：报价单那套 + PI 专属覆盖。
 * @returns {Promise<{labels:object, source:string, reason?:string}>}
 */
export async function piLabelsFor(lang) {
  const code = String(lang || 'en').toLowerCase();
  const { labels: base, source, reason } = await labelsFor(code);
  const builtin = PI_DICT[code];

  if (builtin) return { labels: { ...base, ...builtin }, source, reason };
  if (source === 'fallback') return { labels: { ...base, ...PI_EN }, source, reason };

  const cache = (db().piLabels ||= {});
  if (cache[code] && PI_KEYS.every((k) => typeof cache[code][k] === 'string')) {
    return { labels: { ...base, ...cache[code] }, source };
  }

  const prompt = [
    'You are a translator for international trade documents.',
    `Translate the following JSON values into ${langLabel(code)} (language code: ${code}).`,
    'Keep the same JSON keys and the {n} placeholder. Use concise, standard business-document wording.',
    'Return ONLY the JSON object, no explanation, no markdown fence.',
    JSON.stringify(PI_EN),
  ].join('\n');

  const r = await chat({
    settings: db().settings,
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.1,
    maxTokens: 400,
    feature: 'doc:pi-labels',
  });
  if (!r.ok) {
    return { labels: { ...base, ...PI_EN }, source, reason: r.reason || '模型不可用，PI 抬头已退回英文' };
  }

  const m = String(r.text || '').match(/\{[\s\S]*\}/);
  let parsed = null;
  try { parsed = m ? JSON.parse(m[0]) : null; } catch { parsed = null; }
  if (!parsed || !PI_KEYS.every((k) => typeof parsed[k] === 'string' && parsed[k].trim())) {
    return { labels: { ...base, ...PI_EN }, source, reason: '模型返回的 PI 文案不完整，抬头已退回英文' };
  }
  cache[code] = parsed;
  save();
  return { labels: { ...base, ...parsed }, source };
}

/** 标准付款条款：有定金按比例，没有就 100% 预付 */
export function payTermsOf(labels, deposit) {
  const d = Number(deposit) || 0;
  const tpl = d > 0 ? (labels.payDeposit || PI_EN.payDeposit) : (labels.payFull || PI_EN.payFull);
  return tpl.replace(/\{n\}/g, String(d));
}
