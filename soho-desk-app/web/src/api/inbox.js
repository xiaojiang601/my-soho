/** 多渠道收件箱：会话、收发消息、模板消息、翻译、关联客户 */

import { http } from './http.js';

export const listInbox = () => http.get('/inbox');

/** 打开会话（服务端会把未读数清零） */
export const fetchConversation = (convId) => http.get(`/inbox/${convId}`);

/**
 * 发送文本消息。
 * @param {string} convId 会话 id
 * @param {string} text 中文原文
 * @param {string} target auto=跟随对方语种 / raw=不翻译 / 指定语种码
 */
export const sendMessage = (convId, text, target = 'auto') =>
  http.post(`/inbox/${convId}/send`, { text, target });

export const sendTemplateMessage = (convId, templateId, params, lang) =>
  http.post(`/inbox/${convId}/send-template`, { templateId, params, lang });

export const markConversationRead = (convId) => http.post(`/inbox/${convId}/read`, {});

export const linkConversationCustomer = (convId, customerId) =>
  http.post(`/inbox/${convId}/link`, { customerId });

export const translateMessage = (msgId, target) =>
  http.post(`/messages/${msgId}/translate`, target ? { target } : {});

export const retranslateMessages = (convId = '', limit) =>
  http.post('/messages/retranslate', { convId, limit });

/** 手动注入一条入站消息（没有公网 Webhook 时联调用） */
export const simulateInbound = (payload) => http.post('/inbox/simulate', payload);
