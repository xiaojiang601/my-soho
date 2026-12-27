/** 多渠道收件箱：会话、收发消息、模板消息、翻译、关联客户 */

import { http, authToken } from './http.js';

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

/** 会话所在渠道支持哪些消息类型 */
export const fetchCapabilities = (channel) => http.get(`/inbox/capabilities?channel=${encodeURIComponent(channel)}`);

/** 上传媒体，返回 { id, url, publicUrl, name, size, kind } */
export const uploadInboxMedia = (convId, { name, data, kind }) =>
  http.post('/inbox/media', { convId, name, data, kind });

/**
 * 发媒体消息。
 * @param {string} convId
 * @param {{mediaId?:string, data?:string, name?:string, kind:string, caption?:string, voice?:boolean, target?:string}} p
 */
export const sendMediaMessage = (convId, p) => http.post(`/inbox/${convId}/send-media`, p);

export const sendLocationMessage = (convId, loc) => http.post(`/inbox/${convId}/send-location`, loc);

export const sendContactMessage = (convId, contacts) => http.post(`/inbox/${convId}/send-contact`, { contacts });

export const sendInteractiveMessage = (convId, p) => http.post(`/inbox/${convId}/send-interactive`, p);

/** 重新下载某条消息的媒体（webhook 阶段下载失败时重试） */
export const redownloadMedia = (msgId) => http.post(`/messages/${msgId}/download-media`, {});

export const reactToMessage = (msgId, emoji) => http.post(`/messages/${msgId}/reaction`, { emoji });

/** 语音转文字 */
export const transcribeMessage = (msgId) => http.post(`/messages/${msgId}/transcribe`, {});

/** 转写服务是否已配置 Key */
export const transcribeStatus = () => http.get('/inbox/transcribe-status');

export const markConversationRead = (convId) => http.post(`/inbox/${convId}/read`, {});

export const linkConversationCustomer = (convId, customerId) =>
  http.post(`/inbox/${convId}/link`, { customerId });

export const translateMessage = (msgId, target) =>
  http.post(`/messages/${msgId}/translate`, target ? { target } : {});

export const retranslateMessages = (convId = '', limit) =>
  http.post('/messages/retranslate', { convId, limit });

/** 手动注入一条入站消息（没有公网 Webhook 时联调用） */
export const simulateInbound = (payload) => http.post('/inbox/simulate', payload);

/** 媒体原件地址：给 <img>/<video>/<audio> 的 src 用。token 走 query，因为标签带不了请求头 */
export function mediaUrl(mediaId) {
  if (!mediaId) return '';
  return `/api/media/${mediaId}/raw?token=${encodeURIComponent(authToken())}`;
}
