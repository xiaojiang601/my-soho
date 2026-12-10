/** 会话领域逻辑：列表项视图、对方语种判定 */

import { db } from '../db/index.js';
import { langLabel, langByCountry } from './lang.js';

/** 会话列表项：补上客户名、最后一条消息、消息数、对方语种 */
export function convView(c) {
  const msgs = db().messages.filter((m) => m.convId === c.id).sort((a, b) => a.ts.localeCompare(b.ts));
  const last = msgs[msgs.length - 1];
  const customer = db().customers.find((x) => x.id === c.customerId);
  const peer = convLang(c);
  return {
    ...c,
    customerName: customer ? (customer.name || customer.company) : '',
    lastText: last ? last.text : '',
    lastDir: last ? last.dir : 'in',
    lastAt: last ? last.ts : c.lastAt,
    msgCount: msgs.length,
    peerLang: peer,
    peerLangLabel: langLabel(peer) || 'English',
  };
}

/**
 * 对方说的语种：会话上记的 > 最近一条入站消息识别出的 > 按客户国家兜底 > 英文。
 * 我方发消息默认译成这个语种，而不是一刀切英文。
 */
export function convLang(c) {
  if (!c) return 'en';
  if (c.lang && c.lang !== 'unknown') return c.lang;
  const inbound = db().messages.filter((m) => m.convId === c.id && m.dir === 'in');
  for (let i = inbound.length - 1; i >= 0; i--) {
    const l = inbound[i].lang;
    if (l && l !== 'unknown') return l;
  }
  const customer = db().customers.find((x) => x.id === c.customerId);
  return langByCountry(customer?.country || c.country || '') || 'en';
}

export const findConv = (id) => db().conversations.find((c) => c.id === id);
export const findMsg = (id) => db().messages.find((m) => m.id === id);
