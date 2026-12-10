/** 形式发票（PI）与收汇登记 */

import { authToken, http, requestBlob } from './http.js';

export const createPi = (payload) => http.post('/pis', payload);

export const updatePi = (id, payload) => http.put(`/pis/${id}`, payload);

export const deletePi = (id) => http.del(`/pis/${id}`);

/** 登记一笔到账，服务端会自动推导付款状态并在付清时推进订单状态 */
export const addReceipt = (piId, { a, d }) => http.post(`/pis/${piId}/receipts`, { a, d });

/** 预览数据：实际语种与文案来源；lang 传空则由服务端按客户推断 */
export const fetchPiSheet = (id, lang = '') => http.get(`/pis/${id}/sheet${lang ? `?lang=${encodeURIComponent(lang)}` : ''}`);

/** 导出 PI 的 PDF：返回 { blob, filename, meta }；lang 传空则由服务端按客户推断 */
export const exportPiPdf = (id, lang = '') => requestBlob(`/pis/${id}/pdf${lang ? `?lang=${encodeURIComponent(lang)}` : ''}`);

/**
 * PI 预览地址（弹窗 iframe 用）。
 * iframe 带不了 Authorization 头，所以 token 走查询串，与报价单预览保持一致。
 */
export function piPreviewUrl(id, lang = '') {
  const q = new URLSearchParams();
  if (lang) q.set('lang', lang);
  const token = authToken();
  if (token) q.set('token', token);
  const qs = q.toString();
  return `/api/pis/${id}/preview${qs ? '?' + qs : ''}`;
}
