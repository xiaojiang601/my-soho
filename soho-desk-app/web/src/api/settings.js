/** 设置：成员、汇率、翻译/模型、渠道凭证、备份与重置 */

import { http } from './http.js';

export const updateSettings = (payload) => http.put('/settings', payload);

/* ---- 翻译与模型 ---- */

export const testLlmProvider = (id) => http.post('/llm/test', { id });

export const previewLlm = (text, prefer) => http.post('/llm/preview', { text, prefer });

export const testTranslate = (text, target) => http.post('/translate/test', { text, target });

/* ---- 数据导入 / 重置 ---- */

export const importBackup = (data) => http.post('/import', data);

export const resetData = (mode) => http.post('/admin/reset', { mode });

/** 导出的下载地址（走浏览器直接下载，不经过 fetch） */
export const BACKUP_URL = '/api/backup';
