/**
 * 业务数据仓库（无 Pinia 依赖的轻量方案）。
 *
 * 职责：持有页面需要的共享状态 + 提供「加载 / 发送」等动作。
 * 所有网络请求都委托给 api/ 层，本文件不拼 URL、不处理 token。
 */

import { reactive } from 'vue';
import { fetchState } from '../api/state.js';
import { fetchDashboard } from '../api/dashboard.js';
import {
  listInbox, fetchConversation, sendMessage as apiSendMessage,
  sendTemplateMessage, translateMessage as apiTranslateMessage,
  retranslateMessages, linkConversationCustomer, simulateInbound as apiSimulate,
  fetchCapabilities, uploadInboxMedia, sendMediaMessage,
  sendLocationMessage, sendContactMessage, sendInteractiveMessage,
  reactToMessage, redownloadMedia,
} from '../api/inbox.js';
import { fetchTodos, fetchTodoBadge, fetchNotify } from '../api/todos.js';
import { auth } from './auth.js';

export const store = reactive({
  ready: false,
  state: null,
  dashboard: null,
  inbox: [],
  activeConvId: '',
  thread: [],
  conv: null,
  sseConnected: false,
  /** 各渠道支持的消息类型能力表（按 channel 缓存） */
  capabilities: {},
  /** 待办中心：items 是完整列表，badge 是轻量角标（10 秒轮询） */
  todos: [],
  todoCounts: { bad: 0, warn: 0, info: 0, total: 0 },
  todoReady: false,
});

/** 退出登录 / 登录失效时把业务数据全部丢掉 */
export function resetAppData() {
  store.ready = false;
  store.state = null;
  store.dashboard = null;
  store.inbox = [];
  store.activeConvId = '';
  store.thread = [];
  store.conv = null;
  store.sseConnected = false;
  store.capabilities = {};
  store.todos = [];
  store.todoCounts = { bad: 0, warn: 0, info: 0, total: 0 };
  store.todoReady = false;
  stopTodoPolling();
}

/* ---------------- 加载 ---------------- */

export async function loadState() {
  store.state = await fetchState();
  store.ready = true;
  return store.state;
}

export async function loadDashboard() {
  store.dashboard = await fetchDashboard();
  return store.dashboard;
}

export async function loadTodos() {
  const data = await fetchTodos();
  store.todos = data.items;
  store.todoCounts = data.counts;
  store.todoReady = true;
  return data;
}

/** 只刷角标，不拉全量列表——侧栏与通知轮询用这个 */
export async function loadTodoBadge() {
  const data = await fetchTodoBadge();
  store.todoCounts = { bad: data.bad, warn: data.warn, total: data.total };
  return data;
}

export async function loadInbox() {
  store.inbox = await listInbox();
  return store.inbox;
}

/** 打开一个会话：拉消息、清未读、同步徽标 */
export async function openConversation(id) {
  if (!id) return;
  store.activeConvId = id;
  const data = await fetchConversation(id);
  store.conv = data.conversation;
  store.thread = data.messages;
  const item = store.inbox.find((c) => c.id === id);
  if (item) item.unread = 0;
  if (store.dashboard) store.dashboard.kpi.unread = store.inbox.reduce((s, c) => s + (c.unread || 0), 0);
}

/* ---------------- 收件箱动作 ---------------- */

export async function sendMessage(text, target = 'auto') {
  if (!store.activeConvId) throw new Error('未选择会话');
  const data = await apiSendMessage(store.activeConvId, text, target);
  store.thread.push(data.message);
  const item = store.inbox.find((c) => c.id === store.activeConvId);
  if (item) { item.lastText = text; item.lastDir = 'out'; item.lastAt = data.message.ts; }
  await loadInbox();
  return data;
}

export async function sendTemplate(templateId, params, lang) {
  if (!store.activeConvId) throw new Error('未选择会话');
  const data = await sendTemplateMessage(store.activeConvId, templateId, params, lang);
  store.thread.push(data.message);
  await loadInbox();
  return data;
}

/** 渠道能力表：换会话时才请求一次，缓存在 store.capabilities[channel] */
export async function loadCapabilities(channel) {
  if (!channel) return null;
  store.capabilities ||= {};
  if (store.capabilities[channel]) return store.capabilities[channel];
  try {
    store.capabilities[channel] = await fetchCapabilities(channel);
  } catch {
    store.capabilities[channel] = { text: true, channel };
  }
  return store.capabilities[channel];
}

/** 发送多媒体：先上传拿到 mediaId，再让服务端按渠道发出去 */
export async function sendMedia({ data, name, kind, caption = '', voice = false, target = 'auto' }) {
  if (!store.activeConvId) throw new Error('未选择会话');
  const up = await uploadInboxMedia(store.activeConvId, { name, data, kind });
  const res = await sendMediaMessage(store.activeConvId, { mediaId: up.id, kind, caption, voice, target });
  store.thread.push(res.message);
  await loadInbox();
  return { ...res, media: up };
}

export async function sendLocation(loc) {
  if (!store.activeConvId) throw new Error('未选择会话');
  const res = await sendLocationMessage(store.activeConvId, loc);
  store.thread.push(res.message);
  await loadInbox();
  return res;
}

export async function sendContacts(contacts) {
  if (!store.activeConvId) throw new Error('未选择会话');
  const res = await sendContactMessage(store.activeConvId, contacts);
  store.thread.push(res.message);
  await loadInbox();
  return res;
}

export async function sendInteractive(payload) {
  if (!store.activeConvId) throw new Error('未选择会话');
  const res = await sendInteractiveMessage(store.activeConvId, payload);
  store.thread.push(res.message);
  await loadInbox();
  return res;
}

/** 重试下载某条消息的媒体，成功后替换本地消息记录 */
export async function redownloadMessageMedia(msgId) {
  const data = await redownloadMedia(msgId);
  const idx = store.thread.findIndex((m) => m.id === msgId);
  if (idx >= 0) store.thread[idx] = data.message;
  return data;
}

export async function reactMessage(msgId, emoji) {
  const res = await reactToMessage(msgId, emoji);
  const m = store.thread.find((x) => x.id === msgId);
  if (m) m.myReaction = emoji;
  return res;
}

export async function translateMessage(msgId, target) {
  const data = await apiTranslateMessage(msgId, target);
  const idx = store.thread.findIndex((m) => m.id === msgId);
  if (idx >= 0) store.thread[idx] = data.message;
  return { msg: data.message, note: data.note };
}

export async function retranslateMissing(convId = '') {
  const data = await retranslateMessages(convId);
  if (store.activeConvId) await openConversation(store.activeConvId);
  return data;
}

export async function linkCustomer(customerId) {
  if (!store.activeConvId) return;
  store.conv = await linkConversationCustomer(store.activeConvId, customerId);
  await loadInbox();
}

/** 注入一条入站消息（联调用），随后打开该会话。支持文本以外的类型 */
export async function simulateInbound(payload) {
  const data = await apiSimulate(payload);
  await Promise.all([loadInbox(), loadDashboard()]);
  await openConversation(data.message.convId);
  return data;
}

/* ---------------- 实时推送 ---------------- */

export function connectSSE() {
  // ?nostream=1 时不建立长连接（无头浏览器截图 / 离线排查用）
  if (new URLSearchParams(location.search).has('nostream')) return;
  try {
    // EventSource 不能自定义请求头，token 走查询参数
    const es = new EventSource('/api/events?token=' + encodeURIComponent(auth.token));
    es.addEventListener('hello', () => { store.sseConnected = true; });
    es.addEventListener('message', async () => {
      await loadInbox();
      loadDashboard().catch(() => {});
      if (store.activeConvId) {
        const data = await fetchConversation(store.activeConvId);
        store.conv = data.conversation;
        store.thread = data.messages;
      }
    });
    es.onerror = () => { store.sseConnected = false; };
  } catch { /* EventSource 不可用时退化为手动刷新 */ }
}


/* ---------------- 待办轮询与桌面通知 ----------------
 * 不做真正常驻的定时任务：SOHO 是单机工具，浏览器开着才需要提醒。
 * 30 秒轮一次角标，刚好够用又不至于把笔记本风扇吹起来。
 */

let pollTimer = null;
let lastNotifyAt = 0;

export function startTodoPolling() {
  if (pollTimer) return;
  const tick = async () => {
    try {
      await loadTodoBadge();
      await maybeNotify();
    } catch { /* 网络抖动忽略，下一轮再来 */ }
  };
  tick();
  pollTimer = setInterval(tick, 30000);
}

export function stopTodoPolling() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = null;
}

/**
 * 桌面通知：只在「bad 级、且服务端说没通知过」时弹。
 * 浏览器权限必须先由用户手势触发申请，所以这里只检查、不自动要权限。
 */
async function maybeNotify() {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  // 两次通知至少隔 5 分钟，避免刷屏
  if (Date.now() - lastNotifyAt < 5 * 60 * 1000) return;
  const data = await fetchNotify();
  if (!data.enabled || !data.items.length) return;
  lastNotifyAt = Date.now();
  const first = data.items[0];
  const extra = data.items.length > 1 ? `（另有 ${data.items.length - 1} 条）` : '';
  try {
    const n = new Notification('外贸工作台 · 需要处理', {
      body: first.title + ' — ' + first.reason + extra,
      tag: first.key,
    });
    n.onclick = () => { window.focus(); };
  } catch { /* 某些环境不支持，静默 */ }
}

/** 用户点「开启桌面通知」时调用 */
export async function requestNotifyPermission() {
  if (typeof Notification === 'undefined') return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  try {
    return await Notification.requestPermission();
  } catch {
    return 'unsupported';
  }
}
