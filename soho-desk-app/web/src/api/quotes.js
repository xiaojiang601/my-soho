/** 报价记录与报价单（汇率本身走 settings.rates） */

import { authToken, http, requestBlob } from './http.js';

export const createQuote = (payload) => http.post('/quotes', payload);

export const updateQuote = (id, payload) => http.put(`/quotes/${id}`, payload);

export const deleteQuote = (id) => http.del(`/quotes/${id}`);

/** 报价单的文案与元数据（语种标签、文案来源）；lang 传空则由服务端推断 */
export const fetchQuoteSheet = (id, lang = '') => http.get(`/quotes/${id}/sheet${lang ? `?lang=${encodeURIComponent(lang)}` : ''}`);

/** 导出报价单 PDF，返回 { blob, filename } */
export const exportQuotePdf = (id, lang = '') => requestBlob(`/quotes/${id}/pdf${lang ? `?lang=${encodeURIComponent(lang)}` : ''}`);

/**
 * 报价单预览页地址（弹窗里用 iframe 直接显示）。
 * iframe 带不了 Authorization 头，所以 token 走查询串，与服务端 SSE 的做法一致。
 */
export function quotePreviewUrl(id, lang = '') {
  const q = new URLSearchParams();
  if (lang) q.set('lang', lang);
  const token = authToken();
  if (token) q.set('token', token);
  const qs = q.toString();
  return `/api/quotes/${id}/preview${qs ? '?' + qs : ''}`;
}
