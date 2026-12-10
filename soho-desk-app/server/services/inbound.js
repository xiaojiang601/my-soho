/**
 * 入站消息处理：找到/创建会话、落库、自动识别语种并译成中文、记下对方语种。
 * Webhook（WhatsApp / Messenger）与「模拟入站」都走这里。
 */

import { db, uid, nowISO, touch } from '../db/index.js';
import { detectByScript, langLabel } from './lang.js';
import { translateAuto, providerState } from './translate.js';
import { convView } from './conversation.js';

export async function ingestInbound({ channel, externalId, name, text, ts, channelMsgId }) {
  // WhatsApp 的 from 是纯数字（带国家码、无 +），统一去掉非数字，避免同一客户分裂成两个会话；
  // 非数字 id（手工注入 / 测试值）保留原样，否则会被清成空串导致所有会话挤在一起
  if (channel === 'whatsapp') {
    const digits = String(externalId || '').replace(/\D/g, '');
    externalId = digits || String(externalId || '').trim();
  }

  let conv = db().conversations.find((c) => c.channel === channel && c.externalId === externalId);
  if (!conv) {
    const digits = String(externalId).replace(/\D/g, '');
    const customer = db().customers.find((c) => {
      const cd = String(c.phone || '').replace(/\D/g, '');
      const phoneMatch = cd && digits && (cd.endsWith(digits.slice(-8)) || digits.endsWith(cd.slice(-8)));
      return phoneMatch || (name && c.name && c.name.toLowerCase() === String(name).toLowerCase());
    });
    conv = {
      id: uid('cv'), channel, externalId,
      name: name || (customer ? customer.name : externalId),
      company: customer ? customer.company : '',
      customerId: customer ? customer.id : '',
      unread: 0, lastAt: ts, demo: false,
    };
    db().conversations.push(conv);
  }

  const msg = {
    id: uid('m'), convId: conv.id, dir: 'in', text,
    lang: detectByScript(text) || 'unknown',
    ts: ts || nowISO(), status: 'received', channelMsgId: channelMsgId || '',
    translation: null,
  };

  // 收到即翻译：先识别对方语言，再译成中文，全程不需要手动点
  const s = db().settings.translate;
  if (s.auto !== false && providerState(db().settings).configured) {
    const target = s.target || 'zh';
    const r = await translateAuto({ text, target, settings: db().settings });
    if (r.ok) {
      msg.lang = r.detected && r.detected !== 'unknown' ? r.detected : msg.lang;
      // 记到会话上：我方回消息时默认就译成这个语种
      if (msg.lang && msg.lang !== 'unknown') conv.lang = msg.lang;
      // 对方本来就发中文：不留一条重复的「译文」
      if (!r.skipped) {
        msg.translation = {
          text: r.text, provider: r.provider, mocked: !!r.mocked, target,
          detected: r.detected || '', detectedLabel: r.detectedLabel || langLabel(r.detected),
          auto: true, ts: nowISO(),
        };
      }
    } else {
      msg.translationError = r.reason || '';
    }
  }

  db().messages.push(msg);
  conv.unread = (conv.unread || 0) + 1;
  conv.lastAt = msg.ts;
  touch('message');
  return { message: msg, conversation: convView(conv) };
}
