/**
 * Facebook Messenger Platform 适配器
 * 发送：POST /{pageId}/messages  (Messenger Platform Send API)
 * 接收：Webhook，payload 结构 entry[].messaging[]
 */

export function fbConfigured(cfg) {
  return !!(cfg && cfg.pageAccessToken && cfg.pageId);
}

export async function fbSend({ to, text, cfg }) {
  if (!fbConfigured(cfg)) {
    return { ok: false, error: 'Messenger 未配置：缺少 pageId 或 pageAccessToken' };
  }
  const version = cfg.apiVersion || 'v21.0';
  const url = `https://graph.facebook.com/${version}/${cfg.pageId}/messages?access_token=${encodeURIComponent(cfg.pageAccessToken)}`;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_type: 'RESPONSE',
        recipient: { id: to },
        message: { text },
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = json?.error?.message || `HTTP ${res.status}`;
      const hint = json?.error?.code === 10
        ? '（缺少 pages_messaging 权限，或该用户不在 24 小时互动窗口内）'
        : '';
      return { ok: false, error: msg + hint, raw: json };
    }
    return { ok: true, id: json?.message_id || '' };
  } catch (err) {
    return { ok: false, error: '网络错误：' + err.message };
  }
}

export function parseMessenger(payload) {
  const out = [];
  for (const entry of payload?.entry || []) {
    for (const m of entry?.messaging || []) {
      if (!m.message || m.message.is_echo) continue;
      out.push({
        channel: 'messenger',
        externalId: m.sender?.id || '',
        name: '',
        text: m.message.text || '',
        ts: m.timestamp ? new Date(Number(m.timestamp)).toISOString() : new Date().toISOString(),
        channelMsgId: m.message.mid || '',
        raw: m,
      });
    }
  }
  return out;
}
