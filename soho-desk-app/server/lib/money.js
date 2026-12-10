/** 金额与付款状态：纯函数，汇率表由调用方传入，方便测试与复用 */

export const num = (v) => Number(v) || 0;

export const piTotal = (p) => (p.items || []).reduce((s, i) => s + num(i.q) * num(i.u), 0);

export const piPaid = (p) => (p.receipts || []).reduce((s, r) => s + num(r.a), 0);

export const rateOf = (rates, code) => num(rates?.[code]) || 1;

export const toCNY = (rates, amount, code) => num(amount) * rateOf(rates, code);

export function payStatus(p) {
  const t = piTotal(p), d = piPaid(p);
  if (t <= 0 || d <= 0) return '未付款';
  if (d + 0.005 >= t) return '已付清';
  return '部分付款';
}
