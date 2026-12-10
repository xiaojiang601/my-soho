/** 从客户轨迹跳到收件箱对应会话（跨模块跳转，所以单独放） */

import { store, loadInbox, openConversation } from '../stores/app.js';
import { navigate } from '../router/nav.js';

export async function goConversation(convId) {
  if (!convId) return;
  if (!store.inbox.length) await loadInbox();
  try {
    await openConversation(convId);
    navigate('inbox');
  } catch { /* 会话可能已被删除 */ }
}
