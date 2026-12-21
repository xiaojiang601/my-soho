/** 订单执行节点 / 包装单证 / 成本毛利 / 附件 */

import { http, requestBlob, authToken } from './http.js';

/* ---------- 执行节点 ---------- */

export const fetchMilestones = (piId) => http.get(`/pis/${piId}/milestones`);
export const stampMilestone = (piId, key, payload = {}) => http.post(`/pis/${piId}/milestones/${key}`, payload);
export const undoMilestone = (piId, key) => http.del(`/pis/${piId}/milestones/${key}`);
export const updateShipDoc = (piId, payload) => http.put(`/pis/${piId}/shipdoc`, payload);
export const fetchPipeline = () => http.get('/pipeline');

/* ---------- 包装与单证 ---------- */

export const updatePacking = (piId, payload) => http.put(`/pis/${piId}/packing`, payload);
export const fetchPacking = (piId) => http.get(`/pis/${piId}/packing`);
export const exportCiPdf = (piId) => requestBlob(`/pis/${piId}/ci/pdf`);
export const exportPlPdf = (piId) => requestBlob(`/pis/${piId}/pl/pdf`);

/** CI/PL 的 HTML 预览地址（iframe 用，token 走查询串，与 PI 预览一致） */
export function shipDocPreviewUrl(piId, kind) {
  const q = new URLSearchParams();
  const token = authToken();
  if (token) q.set('token', token);
  const qs = q.toString();
  return `/api/pis/${piId}/${kind}/preview${qs ? '?' + qs : ''}`;
}

/* ---------- 成本与毛利 ---------- */

export const updateCost = (piId, payload) => http.put(`/pis/${piId}/cost`, payload);
export const fetchProfit = (piId) => http.get(`/pis/${piId}/profit`);
export const fetchAging = () => http.get('/aging');

/* ---------- 附件 ---------- */

export const listAttachments = (query = {}) => {
  const qs = new URLSearchParams(Object.entries(query).filter(([, v]) => v)).toString();
  return http.get('/attachments' + (qs ? '?' + qs : ''));
};

export const uploadAttachment = (payload) => http.post('/attachments', payload);
export const deleteAttachment = (id) => http.del(`/attachments/${id}`);
export const fetchAttachmentStats = () => http.get('/attachments/stats');
