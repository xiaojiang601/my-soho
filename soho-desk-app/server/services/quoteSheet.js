/**
 * 报价单（Quotation）对外版式所需的数据与固定文案。
 *
 * 固定文案的中文/英文/西/葡/法/德/俄/阿 是内置人工校对的商务用词；
 * 其余语种在打印时用当前 LLM 译一次，结果缓存进 db.sheetLabels，之后同语种零成本。
 * 条款正文（付款方式/交货期/备注）永远用用户填的原文，不被翻动——避免把数量单位译坏。
 */

import { db, save } from '../db/index.js';
import { chat } from './llm.js';
import { langByCountry, langLabel } from './lang.js';
import { num, rateOf } from '../lib/money.js';
import { addDays } from '../lib/time.js';

/** 从右往左排版的语种 */
const RTL = new Set(['ar', 'he', 'fa', 'ur']);

/** 需要本地化的固定文案键（LLM 兜底时按这套键校验） */
const KEYS = [
  'title', 'seller', 'buyer', 'no', 'date', 'currency', 'incoterm', 'validUntil',
  'colNo', 'colDesc', 'colQty', 'colUnit', 'colAmount', 'total',
  'validity', 'payment', 'delivery', 'remarks', 'bank',
  'buyerConfirm', 'sellerSign', 'days',
  'payDefault', 'deliveryDefault', 'noteDefault',
];

const EN = {
  title: 'QUOTATION',
  seller: 'Seller',
  buyer: 'Buyer',
  no: 'Quotation No.',
  date: 'Date',
  currency: 'Currency',
  incoterm: 'Incoterm',
  validUntil: 'Valid until',
  colNo: 'No.',
  colDesc: 'Description',
  colQty: 'Qty',
  colUnit: 'Unit Price',
  colAmount: 'Amount',
  total: 'Total',
  validity: 'Validity',
  payment: 'Payment terms',
  delivery: 'Delivery time',
  remarks: 'Remarks',
  bank: 'Bank details',
  buyerConfirm: 'Buyer confirmation: ____________________',
  sellerSign: 'Authorized signature: ____________________',
  days: 'days',
  payDefault: '30% T/T in advance, balance before shipment.',
  deliveryDefault: '25 days after receipt of the deposit',
  noteDefault: 'Prices are valid for {n} days due to exchange rate fluctuation.',
};

const DICT = {
  en: EN,

  zh: {
    title: '报价单',
    seller: '卖方',
    buyer: '买方',
    no: '报价单号',
    date: '日期',
    currency: '币种',
    incoterm: '贸易术语',
    validUntil: '有效期至',
    colNo: '序号',
    colDesc: '品名 / 规格',
    colQty: '数量',
    colUnit: '单价',
    colAmount: '金额',
    total: '合计',
    validity: '报价有效期',
    payment: '付款方式',
    delivery: '交货期',
    remarks: '备注',
    bank: '银行信息',
    buyerConfirm: '买方确认：____________________',
    sellerSign: '卖方签字：____________________',
    days: '天',
    payDefault: '30% T/T 预付定金，余款发货前付清。',
    deliveryDefault: '收到定金后 25 天内发货',
    noteDefault: '因汇率波动，本报价自报价日起 {n} 天内有效。',
  },

  es: {
    title: 'COTIZACIÓN',
    seller: 'Vendedor',
    buyer: 'Comprador',
    no: 'N.º de cotización',
    date: 'Fecha',
    currency: 'Moneda',
    incoterm: 'Incoterm',
    validUntil: 'Válido hasta',
    colNo: 'N.º',
    colDesc: 'Descripción',
    colQty: 'Cant.',
    colUnit: 'Precio unitario',
    colAmount: 'Importe',
    total: 'Total',
    validity: 'Validez de la oferta',
    payment: 'Condiciones de pago',
    delivery: 'Plazo de entrega',
    remarks: 'Observaciones',
    bank: 'Datos bancarios',
    buyerConfirm: 'Confirmación del comprador: ____________________',
    sellerSign: 'Firma autorizada: ____________________',
    days: 'días',
    payDefault: '30% T/T como anticipo, saldo antes del embarque.',
    deliveryDefault: '25 días tras recibir el anticipo',
    noteDefault: 'Los precios son válidos por {n} días debido a la fluctuación del tipo de cambio.',
  },

  pt: {
    title: 'COTAÇÃO',
    seller: 'Vendedor',
    buyer: 'Comprador',
    no: 'N.º da cotação',
    date: 'Data',
    currency: 'Moeda',
    incoterm: 'Incoterm',
    validUntil: 'Válido até',
    colNo: 'N.º',
    colDesc: 'Descrição',
    colQty: 'Qtd.',
    colUnit: 'Preço unitário',
    colAmount: 'Valor',
    total: 'Total',
    validity: 'Validade da cotação',
    payment: 'Condições de pagamento',
    delivery: 'Prazo de entrega',
    remarks: 'Observações',
    bank: 'Dados bancários',
    buyerConfirm: 'Confirmação do comprador: ____________________',
    sellerSign: 'Assinatura autorizada: ____________________',
    days: 'dias',
    payDefault: '30% T/T como sinal, saldo antes do embarque.',
    deliveryDefault: '25 dias após o recebimento do sinal',
    noteDefault: 'Os preços são válidos por {n} dias devido à variação cambial.',
  },

  fr: {
    title: 'DEVIS',
    seller: 'Vendeur',
    buyer: 'Acheteur',
    no: 'N° de devis',
    date: 'Date',
    currency: 'Devise',
    incoterm: 'Incoterm',
    validUntil: "Valable jusqu'au",
    colNo: 'N°',
    colDesc: 'Désignation',
    colQty: 'Qté',
    colUnit: 'Prix unitaire',
    colAmount: 'Montant',
    total: 'Total',
    validity: "Validité de l'offre",
    payment: 'Conditions de paiement',
    delivery: 'Délai de livraison',
    remarks: 'Remarques',
    bank: 'Coordonnées bancaires',
    buyerConfirm: "Confirmation de l'acheteur : ____________________",
    sellerSign: 'Signature autorisée : ____________________',
    days: 'jours',
    payDefault: '30 % par virement à la commande, solde avant expédition.',
    deliveryDefault: "25 jours après réception de l'acompte",
    noteDefault: 'Offre valable {n} jours en raison des fluctuations de change.',
  },

  de: {
    title: 'ANGEBOT',
    seller: 'Verkäufer',
    buyer: 'Käufer',
    no: 'Angebots-Nr.',
    date: 'Datum',
    currency: 'Währung',
    incoterm: 'Incoterm',
    validUntil: 'Gültig bis',
    colNo: 'Nr.',
    colDesc: 'Beschreibung',
    colQty: 'Menge',
    colUnit: 'Stückpreis',
    colAmount: 'Betrag',
    total: 'Gesamt',
    validity: 'Angebotsgültigkeit',
    payment: 'Zahlungsbedingungen',
    delivery: 'Lieferzeit',
    remarks: 'Bemerkungen',
    bank: 'Bankverbindung',
    buyerConfirm: 'Bestätigung des Käufers: ____________________',
    sellerSign: 'Unterschrift: ____________________',
    days: 'Tage',
    payDefault: '30 % Anzahlung per T/T, Restbetrag vor Versand.',
    deliveryDefault: '25 Tage nach Eingang der Anzahlung',
    noteDefault: 'Aufgrund von Wechselkursschwankungen ist dieses Angebot {n} Tage gültig.',
  },

  ru: {
    title: 'КОММЕРЧЕСКОЕ ПРЕДЛОЖЕНИЕ',
    seller: 'Продавец',
    buyer: 'Покупатель',
    no: '№ предложения',
    date: 'Дата',
    currency: 'Валюта',
    incoterm: 'Условия поставки',
    validUntil: 'Действительно до',
    colNo: '№',
    colDesc: 'Наименование',
    colQty: 'Кол-во',
    colUnit: 'Цена за ед.',
    colAmount: 'Сумма',
    total: 'Итого',
    validity: 'Срок действия',
    payment: 'Условия оплаты',
    delivery: 'Срок поставки',
    remarks: 'Примечания',
    bank: 'Банковские реквизиты',
    buyerConfirm: 'Подтверждение покупателя: ____________________',
    sellerSign: 'Подпись: ____________________',
    days: 'дней',
    payDefault: '30% предоплата по T/T, остаток до отгрузки.',
    deliveryDefault: '25 дней после получения предоплаты',
    noteDefault: 'Цены действительны {n} дней в связи с колебанием курса валют.',
  },

  ar: {
    title: 'عرض سعر',
    seller: 'البائع',
    buyer: 'المشتري',
    no: 'رقم العرض',
    date: 'التاريخ',
    currency: 'العملة',
    incoterm: 'شرط التسليم',
    validUntil: 'صالح حتى',
    colNo: 'الرقم',
    colDesc: 'الوصف',
    colQty: 'الكمية',
    colUnit: 'سعر الوحدة',
    colAmount: 'المبلغ',
    total: 'الإجمالي',
    validity: 'صلاحية العرض',
    payment: 'شروط الدفع',
    delivery: 'مدة التسليم',
    remarks: 'ملاحظات',
    bank: 'البيانات البنكية',
    buyerConfirm: 'تأكيد المشتري: ____________________',
    sellerSign: 'التوقيع المعتمد: ____________________',
    days: 'يوم',
    payDefault: 'دفعة مقدمة 30% بالتحويل البنكي، والباقي قبل الشحن.',
    deliveryDefault: '25 يومًا بعد استلام الدفعة المقدمة',
    noteDefault: 'الأسعار صالحة لمدة {n} يومًا بسبب تقلبات سعر الصرف.',
  },
};

/** 内置语种直接返回；其余走 LLM 一次并缓存 */
export async function labelsFor(lang) {
  const code = String(lang || 'en').toLowerCase();
  if (DICT[code]) return { labels: DICT[code], source: 'builtin' };

  const cache = (db().sheetLabels ||= {});
  if (cache[code] && KEYS.every((k) => typeof cache[code][k] === 'string')) {
    return { labels: cache[code], source: 'cache' };
  }

  const prompt = [
    'You are a translator for international trade documents.',
    `Translate the following JSON values into ${langLabel(code)} (language code: ${code}).`,
    'Keep the same JSON keys and the {n} placeholder. Use concise, standard business-document wording.',
    'Return ONLY the JSON object, no explanation, no markdown fence.',
    JSON.stringify(EN),
  ].join('\n');

  const r = await chat({
    settings: db().settings,
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.1,
    maxTokens: 1200,
    feature: 'quotation.translate',
  });
  if (!r.ok) return { labels: EN, source: 'fallback', reason: r.reason || '模型不可用' };

  const m = String(r.text || '').match(/\{[\s\S]*\}/);
  let parsed = null;
  try { parsed = m ? JSON.parse(m[0]) : null; } catch { parsed = null; }
  if (!parsed || !KEYS.every((k) => typeof parsed[k] === 'string' && parsed[k].trim())) {
    return { labels: EN, source: 'fallback', reason: '模型返回的内容不是完整的文案表' };
  }
  cache[code] = parsed;
  save();
  return { labels: parsed, source: 'llm' };
}

/** 该语种是否从右往左排版（阿拉伯语单据要整页镜像） */
export const dirOf = (lang) => (RTL.has(String(lang || '').toLowerCase()) ? 'rtl' : 'ltr');

/**
 * 单据语种：单据上的显式语种 > 该客户最近会话说的语言 > 客户国家推断 > 英文。
 * 已确认的口径是「会话语言优先」：巴西客户说葡语就出葡语；德国客户若一直用英语沟通，
 * 就出英语而不是硬套德语——国家只作为没有会话记录时的兜底。
 * 需要德语/西语等特定语种时，在报价弹窗或 PI 编辑里显式指定 lang 即可覆盖。
 * 报价单与 PI 共用这套优先级，避免两边判出不同语种。
 */
export function resolveDocLang({ lang, custId } = {}) {
  if (lang) return lang;
  const conv = db().conversations
    .filter((c) => c.customerId && c.customerId === custId && c.lang && c.lang !== 'unknown')
    .sort((a, b) => String(b.lastAt).localeCompare(String(a.lastAt)))[0];
  if (conv?.lang) return conv.lang;
  const cust = db().customers.find((c) => c.id === custId);
  return langByCountry(cust?.country) || 'en';
}

export const resolveQuoteLang = (q) => resolveDocLang({ lang: q?.lang, custId: q?.custId });

/** 组装打印所需的全部数据（前端只渲染，不再算数） */
export function sheetPayload(q, { lang, labels, source } = {}) {
  const cust = db().customers.find((c) => c.id === q.custId) || {};
  const seller = db().settings.seller || {};
  const cur = q.cur || 'USD';
  const items = (q.items || []).map((i) => ({
    d: i.d || '未命名',
    q: num(i.q),
    u: num(i.u),
    amount: num(i.q) * num(i.u),
  }));
  const total = items.reduce((s, i) => s + i.amount, 0);
  const valid = num(q.valid) || 15;

  return {
    quote: { ...q, cur, items, valid, total },
    items,
    total,
    cur,
    rate: rateOf(db().rates, cur),
    seller,
    buyer: {
      company: cust.company || '', name: cust.name || '', email: cust.email || '',
      city: cust.city || '', country: cust.country || '',
    },
    validUntil: addDays(q.date, valid),
    lang,
    dir: dirOf(lang),
    langLabel: langLabel(lang) || lang,
    labelsSource: source,
    labels,
  };
}
