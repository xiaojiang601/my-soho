/** 展示格式化：金额、数字、缩写、头像缩写、语种名 */

import { SYM, LANG_LABELS, LANG_ZH, WA_LANGS } from './constants.js';

export const fmtNum = (n) => (Number(n) || 0).toLocaleString('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export const money = (amt, cur) => (SYM[cur] || '') + fmtNum(amt);

/** 1.2k / 3.4M 这类紧凑数字，用于看板卡片 */
export const compact = (n) => {
  const v = Number(n) || 0;
  if (Math.abs(v) >= 1e6) return (v / 1e6).toFixed(1) + 'M';
  if (Math.abs(v) >= 1e3) return (v / 1e3).toFixed(0) + 'k';
  return String(Math.round(v));
};

/** 公司 / 人名的头像缩写：中文取前两字，英文取前两个词首字母 */
export const initials = (s) => {
  const str = String(s || '').trim();
  if (!str) return '··';
  if (/[\u4e00-\u9fa5]/.test(str)) return str.slice(0, 2);
  const w = str.replace(/[^A-Za-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
  if (!w.length) return '··';
  if (w.length === 1) return w[0].slice(0, 2).toUpperCase();
  return (w[0][0] + w[1][0]).toUpperCase();
};

/** 语种码 → 展示名（本地语名，用于消息气泡、标签这类窄位置） */
export const langLabel = (c) => (c ? LANG_LABELS[String(c).toLowerCase()] || String(c).toUpperCase() : '');

/**
 * 语种码 → 「本地语名 · 中文名」，只给下拉选项用。
 * 中文自己就是中文，两者相同就只显示一份。
 */
export const langLabelCn = (c) => {
  if (!c) return '';
  const code = String(c).toLowerCase();
  const native = LANG_LABELS[code];
  const cn = LANG_ZH[code];
  if (!native && !cn) return String(c).toUpperCase();
  if (!cn || cn === native) return native || cn;
  if (!native) return cn;
  return `${native} · ${cn}`;
};

/** WhatsApp 模板语种码 → 「English (US) · 英语（美国）」；不在表里的码原样返回 */
export const waLangLabel = (code) => {
  const c = String(code || '').trim();
  const hit = WA_LANGS.find(([k]) => k === c);
  if (!hit) return c;
  return hit[2] ? `${hit[1]} · ${hit[2]}` : hit[1];
};

/** 两位语种码（pt / es / zh…）→ WhatsApp 模板里该语种的默认地区码 */
export const waLangFor = (code2) => {
  const c = String(code2 || '').trim().toLowerCase();
  if (!c) return '';
  const exact = WA_LANGS.find(([k]) => k.toLowerCase() === c);
  if (exact) return exact[0];
  const hit = WA_LANGS.find(([k]) => k.split('_')[0] === c);
  return hit ? hit[0] : '';
};
