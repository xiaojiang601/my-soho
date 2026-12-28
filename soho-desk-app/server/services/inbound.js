/**
 * 入站消息处理：找到/创建会话、落库、自动识别语种并译成中文、记下对方语种。
 * Webhook（WhatsApp / Messenger）与「模拟入站」都走这里。
 *
 * 去重：Meta 的 webhook 是「至少一次」投递——网络抖动、我方 5xx、Meta 侧重试都会导致
 * 同一条消息被推多次，同一 channelMsgId 会入库两遍。聊天记录里出现重复气泡就是它造成的。
 * 所以这里按 (channel, channelMsgId) 幂等：命中已存在就直接返回，不再 push、不再 +1 未读。
 * 没有 channelMsgId 的（手工注入/模拟）按「渠道 + 外部 id + 文本 + 时间戳」兜底判重。
 */

import { db, uid, nowISO, touch } from '../db/index.js';
import { detectByScript, langLabel } from './lang.js';
import { translateAuto, providerState } from './translate.js';
import { convView } from './conversation.js';
import { saveMedia, downloadMetaMedia, downloadRemoteMedia } from './media.js';
import { kindOfMime } from './msgTypes.js';

/** 已在库中的同类消息（幂等判断） */
function findExisting({ channel, externalId, channelMsgId, text, ts }) {
  const list = db().messages;
  if (channelMsgId) {
    const hit = list.find((m) => m.channelMsgId && m.channelMsgId === channelMsgId && m.dir === 'in');
    if (hit) return hit;
  }
  // 没有 Message ID 的（部分渠道的类型回调）用「同一发送人 + 同一文本 + 同一时间戳」兜底
  if (text) {
    return list.find((m) => m.dir === 'in'
      && m.channelMsgId === ''
      && m.ts === ts
      && m.text === text
      && m.channel === channel
      && m.externalId === externalId) || null;
  }
  return null;
}

/** 从类型化消息里取出可翻译/可展示的文字部分 */
function textOf({ kind, text, caption, location, contacts, name }) {
  if (text) return text;
  if (caption) return caption;
  if (kind === 'location' && location) {
    return `📍 ${location.isLive ? '实时位置' : (location.name || '位置')}${location.address ? ' · ' + location.address : ''}`
      + `\n${location.lat ?? ''},${location.lng ?? ''}`;
  }
  if ((kind === 'contact' || kind === 'contacts') && contacts?.length) {
    return contacts.map((c) => `👤 ${c.name || '联系人'}${c.phone ? ' · +' + String(c.phone).replace(/^\+/, '') : ''}`).join('\n');
  }
  if (kind === 'sticker') return '［贴纸］';
  if (kind === 'reaction') return `［表情回应 ${text || ''}］`;
  if (kind === 'audio') return '［语音消息］';
  if (kind === 'image') return '［图片］';
  if (kind === 'video') return '［视频］';
  if (kind === 'document') return `［文件］${name || ''}`;
  return '';
}

/**
 * @param {object} p
 * @param {'whatsapp'|'messenger'|string} p.channel
 * @param {string} p.externalId 对方在该渠道的唯一 id
 * @param {string} [p.name]     对方昵称
 * @param {string} [p.text]     文本内容
 * @param {string} [p.ts]       ISO 时间
 * @param {string} [p.channelMsgId]
 * @param {string} [p.kind]     msgTypes.KINDS 的 key，默认 text
 * @param {string} [p.caption]  媒体附言
 * @param {object} [p.media]    { buf, name, mime, size } 已下载的二进制 / 或 { url, mime, name, metaId }
 * @param {object} [p.location] { lat, lng, name, address }
 * @param {Array}  [p.contacts] [{ name, phone, org }]
 * @param {object} [p.raw]      原始 payload，排障用
 */
export async function ingestInbound({
  channel, externalId, name, text, ts, channelMsgId,
  personalConv = null, history = false, outgoing = false,
  kind = 'text', caption = '', media = null, location = null, contacts = null, raw = null,
}) {
  // WhatsApp 的 from 是纯数字（带国家码、无 +），统一去掉非数字，避免同一客户分裂成两个会话；
  // 非数字 id（手工注入 / 测试值）保留原样，否则会被清成空串导致所有会话挤在一起
  if (channel === 'whatsapp') {
    const digits = String(externalId || '').replace(/\D/g, '');
    externalId = digits || String(externalId || '').trim();
  }
  const at = ts || nowISO();

  // ① 幂等：同一条消息重复投递直接返回，不重复入库、不重复 +1 未读
  const dup = findExisting({ channel, externalId, channelMsgId, text, ts: at });
  if (dup) {
    if (!dup.channelMsgId && channelMsgId) { dup.channelMsgId = channelMsgId; touch('message'); }
    const conv = db().conversations.find((c) => c.id === dup.convId);
    return { message: dup, conversation: conv ? convView(conv) : null, duplicate: true };
  }

  if(channel==='waweb' && !personalConv) throw Error('缺少扫码会话');
  let conv = personalConv || db().conversations.find((c) => c.channel === channel && c.externalId === externalId);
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
      unread: 0, lastAt: at, demo: false,
    };
    db().conversations.push(conv);
  }
  // 会话上冗余一份渠道 id，便于判重与排障
  conv.externalId = externalId;

  const msgId = uid('m');

  // ② 媒体落盘（下载失败不丢消息：留下原 id / url，之后可在界面上点「重新下载」）
  let mediaRec = null;
  if (media) {
    if (media.buf && media.buf.length) {
      try {
        mediaRec = saveMedia({
          buf: media.buf,
          name: media.name || `${kind}-${msgId}`,
          mime: media.mime || '',
          kind: media.kind || kindOfMime(media.mime) || kind,
          convId: conv.id, msgId, origin: 'in',
          extra: { metaId: media.metaId || '' },
        });
      } catch (err) {
        console.warn('[inbound] 媒体落盘失败', err.message);
      }
    } else if (media.metaId || media.url) {
      // 没随 webhook 带二进制：
      // - WhatsApp 只给 media id，走 Graph API 两步下载
      // - Messenger 只给附件 url，直接公网下载
      const cfg = db().settings.channels?.[channel] || {};
      const r = media.metaId
        ? await downloadMetaMedia({ mediaId: media.metaId, cfg }).catch((e) => ({ ok: false, error: e.message }))
        : await downloadRemoteMedia({ url: media.url, cfg });
      if (r.ok && r.buf?.length) {
        try {
          mediaRec = saveMedia({
            buf: r.buf,
            name: media.name || `${kind}-${msgId}`,
            mime: r.mime || media.mime || '',
            kind: media.kind || kindOfMime(r.mime || media.mime),
            convId: conv.id, msgId, origin: 'in',
            extra: { ...(media.metaId ? { metaId: media.metaId } : { sourceUrl: media.url }) },
          });
        } catch (err) {
          console.warn('[inbound] 媒体落盘失败', err.message);
        }
      } else {
        console.warn('[inbound] 媒体下载失败', media.metaId || media.url, r.error);
      }
    }
  }

  const body = textOf({ kind, text, caption, location, contacts, name: media?.name });

  const msg = {
    id: msgId, convId: conv.id, dir: outgoing?'out':'in',
    kind,
    text: body,
    caption: caption || '',
    lang: detectByScript(body) || 'unknown',
    ts: at, status: outgoing?'sent':'received', channelMsgId: channelMsgId || '',
    mediaId: mediaRec ? mediaRec.id : '',
    mediaMetaId: media?.metaId || '',
    mediaUrl: media?.url || '',
    mediaName: mediaRec ? mediaRec.name : (media?.name || ''),
    mediaMime: mediaRec ? mediaRec.mime : (media?.mime || ''),
    mediaSize: mediaRec ? mediaRec.size : 0,
    ...(location ? { location } : {}),
    ...(contacts ? { contacts } : {}),
    ...(raw ? { rawType: raw.type || '' } : {}),
    translation: null,
  };

  // ③ 收到即翻译：先识别对方语言，再译成中文，全程不需要手动点
  //    贴纸/表情/位置这类没有语义的不翻，省一次模型调用
  const translatable = ['text', 'image', 'video', 'document', 'audio', 'button', 'interactive']
    .includes(kind) && body;
  const s = db().settings.translate;
  if (!personalConv && translatable && s.auto !== false && providerState(db().settings).configured) {
    const target = s.target || 'zh';
    const r = await translateAuto({ text: body, target, settings: db().settings, feature: 'translate:inbound' });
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
  if (!history && !outgoing) conv.unread = (conv.unread || 0) + 1;
  if (!personalConv || msg.ts>conv.lastAt) conv.lastAt = msg.ts;
  if (mediaRec) {
    mediaRec.msgId = msg.id;
    mediaRec.convId = conv.id;
  }
  touch('message');

  // ④ 语音入库且开了自动转写：异步转文字，别阻塞 webhook 回包（Meta 要求几秒内 200）
  // 手动转写接口不受此开关影响；这里必须同时检查 auto 和密钥，不能只查 transcribeReady。
  if (!personalConv && kind === 'audio' && mediaRec) {
    import('./transcribe.js').then(({ transcribeMessage, transcribeCfg }) => {
      const cfg = transcribeCfg(db().settings);
      if (!cfg.auto || !cfg.apiKey) return;
      transcribeMessage(msg.id, db().settings, 'transcribe:auto')
        .then((r) => { if (r.ok) touch('message'); })
        .catch(() => {});
    }).catch(() => {});
  }
  return { message: msg, conversation: convView(conv), duplicate: false };
}
