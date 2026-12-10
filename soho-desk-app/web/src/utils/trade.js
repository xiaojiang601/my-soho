/** 外贸单据的计算：PI 总额、已收、付款状态、收款进度 */

export const piTotal = (p) => (p.items || []).reduce((s, i) => s + (Number(i.q) || 0) * (Number(i.u) || 0), 0);

export const piPaid = (p) => (p.receipts || []).reduce((s, r) => s + (Number(r.a) || 0), 0);

export const payStatus = (p) => {
  const t = piTotal(p), d = piPaid(p);
  if (t <= 0 || d <= 0) return '未付款';
  if (d + 0.005 >= t) return '已付清';
  return '部分付款';
};

/** 已收占比，封顶 100（溢收不显示成 120%） */
export const paidPct = (p) => {
  const t = piTotal(p);
  return t <= 0 ? 0 : Math.min(100, Math.round((piPaid(p) / t) * 100));
};
