/**
 * Facebook Messenger Platform 适配器
 * 发送：POST /{pageId}/messages  (Messenger Platform Send API)
 * 接收：Webhook，payload 结构 entry[].messaging[]
 *
 * 与 WhatsApp 的差别（都会影响实现，记在这里省得再踩）：
 * - 媒体只能用「可公开访问的 URL」，不接受本地二进制；所以出站媒体要先用 /media-public/ 暴露
 * - 音频/视频/文件都归到 attachment type（image|video|audio|file），不看扩展名
 * - 位置没有原生类型，官方做法是发一条带坐标的地图链接
 * - 没有模板消息（模板 = Message Tags / 付费的 Recurring Notifications，本系统不接）
 */

const ATTACH_TYPE = { image: 'image', video: 'video', audio: 'audio', document: 'file', sticker: 'image' };

export function fbConfigured(cfg) {
  return !!(cfg && cfg.pageAccessToken && cfg.pageId);
}

function sendUrl(cfg) {
  const version = cfg.apiVersion || 'v21.0';
  return `https://graph.facebook.com/${version}/${cfg.pageId}/messages?access_token=${encodeURIComponent(cfg.pageAccessToken)}`;
}

/** 统一 POST，统一错误话术 */
async function post(cfg, payload) {
  try {
    const res = await fetch(sendUrl(cfg), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const code = json?.error?.code;
      const msg = json?.error?.message || `HTTP ${res.status}`;
      const hints = {
        10: '（缺少 pages_messaging 权限，或该用户不在 24 小时互动窗口内）',
        100: '（参数不合法，常见于媒体 URL 不可公开访问或 recipient id 无效）',
        2018108: '（该用户已停用消息接收或拉黑了这个主页）',
      };
      return { ok: false, error: msg + (hints[code] ? hints[code] : ''), raw: json, code };
    }
    return { ok: true, id: json?.message_id || '' };
  } catch (err) {
    return { ok: false, error: '网络错误：' + err.message };
  }
}

export async function fbSend({ to, text, cfg }) {
  if (!fbConfigured(cfg)) {
    return { ok: false, error: 'Messenger 未配置：缺少 pageId 或 pageAccessToken' };
  }
  return post(cfg, {
    messaging_type: 'RESPONSE',
    recipient: { id: to },
    message: { text },
  });
}

/**
 * 发媒体：URL 必须公网可访问（本系统用 /media-public/<id>/<token>）
 * @param {{to:string, kind:string, url:string, caption?:string, cfg:object}} p
 */
export async function fbSendMedia({ to, kind, url, caption = '', cfg }) {
  if (!fbConfigured(cfg)) {
    return { ok: false, error: 'Messenger 未配置：缺少 pageId 或 pageAccessToken' };
  }
  const type = ATTACH_TYPE[kind];
  if (!type) return { ok: false, error: `Messenger 不支持的媒体类型：${kind}` };
  if (!url) return { ok: false, error: '缺少媒体地址' };
  return post(cfg, {
    messaging_type: 'RESPONSE',
    recipient: { id: to },
    message: {
      attachment: { type, payload: { url, is_reusable: true } },
      ...(caption ? { text: caption } : {}),
    },
  });
}

/** 发位置：Messenger 无原生类型，发地图链接（OpenStreetMap 不要求 key） */
export async function fbSendLocation({ to, lat, lng, name = '', address = '', cfg }) {
  if (!fbConfigured(cfg)) {
    return { ok: false, error: 'Messenger 未配置：缺少 pageId 或 pageAccessToken' };
  }
  if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) {
    return { ok: false, error: '经纬度不合法' };
  }
  const label = name || 'Location';
  const mapUrl = `https://www.openstreetmap.org/?mlat=${Number(lat)}&mlon=${Number(lng)}#map=16/${Number(lat)}/${Number(lng)}`;
  return post(cfg, {
    messaging_type: 'RESPONSE',
    recipient: { id: to },
    message: {
      text: `📍 ${label}${address ? '\n' + address : ''}\n${mapUrl}`,
    },
  });
}

/** 名片：同样没有原生类型，发 vCard 文本块 */
export async function fbSendContact({ to, contacts = [], cfg }) {
  if (!fbConfigured(cfg)) {
    return { ok: false, error: 'Messenger 未配置：缺少 pageId 或 pageAccessToken' };
  }
  const list = (contacts || []).filter((c) => c && (c.name || c.phone));
  if (!list.length) return { ok: false, error: '缺少联系人信息' };
  const lines = ['👤 Contact'];
  list.forEach((c) => {
    lines.push(`Name: ${c.name || '-'}`);
    if (c.phone) lines.push(`Phone: ${c.phone}`);
    if (c.org) lines.push(`Company: ${c.org}`);
    lines.push('');
  });
  return post(cfg, {
    messaging_type: 'RESPONSE',
    recipient: { id: to },
    message: { text: lines.join('\n').trim() },
  });
}

/** 把 webhook 事件解析成统一的 inbound 消息数组（全类型） */
export function parseMessenger(payload) {
  const out = [];
  for (const entry of payload?.entry || []) {
    // 送达 / 已读回执
    for (const d of entry?.delivery?.mids ? [entry.delivery] : []) {
      out.push({
        channel: 'messenger',
        externalId: d.recipient_id || '',
        name: '', text: '',
        ts: d.watermark ? new Date(Number(d.watermark)).toISOString() : new Date().toISOString(),
        channelMsgId: '', kind: 'system', raw: { type: 'delivery' },
        statusUpdate: { id: (d.mids || []).join(','), status: 'delivered', recipient: d.recipient_id || '' },
      });
    }
    for (const r of entry?.read?.watermark ? [entry.read] : []) {
      out.push({
        channel: 'messenger',
        externalId: r.recipient_id || '',
        name: '', text: '',
        ts: r.watermark ? new Date(Number(r.watermark)).toISOString() : new Date().toISOString(),
        channelMsgId: '', kind: 'system', raw: { type: 'read' },
        statusUpdate: { id: '', status: 'read', recipient: r.recipient_id || '' },
      });
    }

    for (const m of entry?.messaging || []) {
      if (m.delivery?.mids || m.read?.seq != null) continue;
      if (!m.message) continue;
      // 自己发的消息会被回灌（is_echo），messages 里已有记录，跳过避免重复
      if (m.message.is_echo) continue;

      const base = {
        channel: 'messenger',
        externalId: m.sender?.id || '',
        name: '',
        ts: m.timestamp ? new Date(Number(m.timestamp)).toISOString() : new Date().toISOString(),
        channelMsgId: m.message.mid || '',
        raw: m,
      };
      const msg = m.message;

      // 表情回应 / 送达信息也算 message，要先排掉
      if (msg.is_deleted) { out.push({ ...base, kind: 'system', text: '［对方撤回了一条消息］' }); continue; }
      if (m.reaction) {
        out.push({ ...base, kind: 'reaction', text: m.reaction.emoji || '', reactionTo: m.reaction.mid || '' });
        continue;
      }

      if (msg.quick_reply) {
        out.push({ ...base, kind: 'button', text: msg.text || msg.quick_reply.payload || '', payload: msg.quick_reply.payload || '' });
        continue;
      }

      if (Array.isArray(msg.attachments) && msg.attachments.length) {
        const a = msg.attachments[0];
        const t = a.type || 'file';
        const kind = t === 'fallback' ? 'unsupported'
          : t === 'template' ? 'unsupported'
            : t === 'location' ? 'location'
              : t === 'image' ? 'image'
                : t === 'video' ? 'video'
                  : t === 'audio' ? 'audio' : 'document';
        const url = a.payload?.url || '';
        const item = {
          ...base,
          kind,
          text: '',
          caption: msg.text || '',
          media: url ? { url, mime: '', name: a.payload?.name || '', kind } : null,
        };
        if (kind === 'location') {
          const coords = a.payload?.coordinates || {};
          item.location = { lat: coords.lat, lng: coords.long, name: a.title || '', address: a.payload?.url || '' };
          item.media = null;
        }
        if (kind === 'unsupported') item.text = `［暂不支持的附件类型：${t}］`;
        out.push(item);
        continue;
      }

      if (msg.text) {
        out.push({ ...base, kind: 'text', text: msg.text });
        continue;
      }

      out.push({ ...base, kind: 'unsupported', text: '［暂不支持的消息内容］' });
    }
  }
  return out;
}
