/**
 * 状态 → 颜色语义。
 * 业务代码只认语义 class（b-amber / b-green …），由 tagType() 统一映射到 el-tag 的 type，
 * 这样换 UI 库或换配色只改这一处。
 */

import { diffDays, todayStr } from './date.js';

const STAGE_CLASS = { 意向: 'b-amber', 跟进中: 'b-blue', 已成交: 'b-green', 已流失: 'b-gray' };
const PAY_CLASS = { 未付款: 'b-red', 部分付款: 'b-amber', 已付清: 'b-green' };
const ORDER_CLASS = { 待确认: 'b-gray', 生产中: 'b-amber', 待发货: 'b-blue', 已完成: 'b-green' };
const TAG_TYPE = {
  'b-amber': 'warning', 'b-blue': 'primary', 'b-green': 'success',
  'b-gray': 'info', 'b-red': 'danger', 'b-mock': 'warning',
};
/** 语义 class → 纯文本配色（KvList 等不用 el-tag 的地方） */
const TONE = {
  'b-amber': 'warn', 'b-blue': 'accent', 'b-green': 'ok',
  'b-gray': 'mut', 'b-red': 'danger', 'b-mock': 'warn',
};

export const stageClass = (s) => STAGE_CLASS[s] || 'b-gray';
export const payClass = (s) => PAY_CLASS[s] || 'b-gray';
export const orderClass = (s) => ORDER_CLASS[s] || 'b-gray';

/** 语义 class → el-tag type */
export const tagType = (cls) => TAG_TYPE[String(cls || '').trim()] || 'info';

/** 语义 class → KvList 的 tone */
export const toneOf = (cls) => TONE[String(cls || '').trim()] || '';

/**
 * 下次跟进日 → { cls, text, days }。
 * 逾期红 / 今日琥珀 / 3 天内蓝 / 更远灰；withDate 为真时把具体日期缀在文案后（抽屉、信息栏用）。
 */
export function followDue(next, { withDate = false } = {}) {
  if (!next) return { cls: 'b-gray', text: '未设置', days: null };
  const d = diffDays(todayStr(), next);
  const tail = withDate ? ` · ${next}` : '';
  if (d < 0) return { cls: 'b-red', text: `逾期 ${-d} 天${tail}`, days: d };
  if (d === 0) return { cls: 'b-amber', text: `${withDate ? '今天该跟进' : '今日'}${tail}`, days: 0 };
  if (d <= 3) return { cls: 'b-blue', text: `${d} 天后${tail}`, days: d };
  return { cls: 'b-gray', text: `${next} · ${d} 天后`, days: d };
}
