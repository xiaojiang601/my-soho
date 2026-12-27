/**
 * WhatsApp Business Cloud API 适配器（Meta Graph API）
 * 发送：POST /{phoneNumberId}/messages
 * 接收：Webhook，payload 结构 entry[].changes[].value.{messages,contacts}
 *
 * 消息类型有两种：
 * - text    ：只能在客户最后一次发言后的 24 小时会话窗口内发，超出即报 131047
 * - template：必须先在 Meta 后台创建并审核通过，不受 24 小时窗口限制，用于首触与窗口外唤回
 */

const TEMPLATE_ERROR_HINTS = {
  132000: '模板不存在或变量个数与审核通过的版本不一致，请在 Meta 后台核对模板名与 {{n}} 数量',
  132001: '该模板未在此语言下审核通过，请检查模板语言代码（如 en_US / zh_CN）',
  132005: '变量内容与模板定义不匹配（长度或换行超出限制）',
  132007: '模板内容触发 Meta 政策限制，请在后台查看审核意见',
  132012: '模板已被暂停使用',
  132015: '模板已停止使用，需重新提交审核',
};

export function waConfigured(cfg) {
  return !!(cfg && cfg.phoneNumberId && cfg.accessToken);
}

/**
 * 内置模板：首触破冰 · 需求挖掘
 * 刻意不报价：先问用途/工况、用量、现有供应商的问题，句末留出继续聊的口子。
 * 正文必须与 Meta 后台审核通过的模板逐字一致（除变量位置），参数个数不能改。
 */
export const BUILTIN_TEMPLATES = [
  {
    id: 'intro_needs_discovery',
    name: 'intro_needs_discovery',
    lang: 'en_US',
    langLabel: 'English (US)',
    category: 'MARKETING',
    label: '首触破冰 · 需求挖掘（不报价）',
    about: '第一次接触或对方刚发来一句话时用。先了解用途、工况、用量与现有供应商的痛点，不主动报价，结尾留话口。',
    params: [
      { key: 'contact', label: '对方称呼', example: 'Michael' },
      { key: 'company', label: '我方公司名', example: 'Ningbo XX Machinery Co., Ltd.' },
    ],
    body: `Hi {{1}}, thanks for getting in touch with {{2}}.

Before I send any price list, I would rather understand your situation first, so whatever I offer actually fits your market.

Could you tell me a little:
1) What will you use the product for, and what working conditions does it have to handle?
2) Roughly what quantity do you expect for a trial order, and over a full year?
3) Is there anything your current supplier does not handle well — lead time, quality consistency, or documents?

No rush on pricing. Once I know the above I will put together a proposal that matches, and I am glad to answer anything you ask in the meantime.`,
    bodyZh: `您好 {{1}}，感谢您联系 {{2}}。

在发报价单之前，我想先把您的情况了解清楚，这样给出的方案才真正贴合您的市场。

方便的话，能否先告诉我几点：
1）这款产品您主要用在什么场景，需要应对哪些工况？
2）试单大概多少量，全年用量又是多少？
3）目前的供应商在交期、品质稳定性或单证上，有没有让您不太顺手的地方？

价格不着急。等这几点清楚了，我再出一份对得上的方案；这期间您有什么问题随时问我。`,
    builtin: true,
  },
  {
    id: 'followup_no_reply',
    name: 'followup_no_reply',
    lang: 'en_US',
    langLabel: 'English (US)',
    category: 'MARKETING',
    label: '跟进唤回 · 对方没回（轻推一下）',
    about: '发过消息但几天没回音时用。只补一条有用的信息 + 一个低门槛问题，不催单。',
    params: [
      { key: 'contact', label: '对方称呼', example: 'Michael' },
      { key: 'topic', label: '上次聊到的事', example: 'the HP-200 pump for your Hamburg line' },
    ],
    body: `Hi {{1}}, just leaving this here in case it is useful.

I kept thinking about {{2}} — most buyers in your position end up stuck on the same two points: whether the unit holds up under continuous duty, and how fast spare parts arrive when something fails.

If it helps, I can send you the field data from two customers running the same duty cycle, plus our spare-parts lead time. No commitment needed.

Is that worth a look, or is the timing just not right yet? Either answer is fine — I will follow your lead.`,
    bodyZh: `您好 {{1}}，留一条信息在这儿，也许用得上。

关于{{2}}，我一直记着这件事。和您情况相近的买家，最后往往卡在同样两点上：设备能不能扛住连续工况，以及出故障时备件多久能到。

如果有用，我可以把两家同工况客户的现场数据发您，再加上我们的备件交期。不需要任何承诺。

您看这个值得看一眼，还是眼下时机确实不对？两种回答都可以，我按您的节奏来。`,
    builtin: true,
  },
];

/** 把设置里的模板与本内置模板合并：内置的永远在，自定义的追加 */
export function resolveTemplates(settings) {
  const cfg = settings?.channels?.whatsapp || {};
  const custom = Array.isArray(cfg.templates) ? cfg.templates : [];
  const list = BUILTIN_TEMPLATES.map((b) => {
    const saved = custom.find((t) => t && t.id === b.id);
    // 内置模板只允许改「是否启用」和显示名，正文/模板名/变量数一律锁定：
    // 改了正文发出去就和 Meta 审核通过的版本不一致，必然报 132000。
    if (!saved) return { ...b };
    return { ...b, label: saved.label || b.label, enabled: saved.enabled !== false };
  });
  for (const t of custom) {
    if (!t || !t.id || !t.name) continue;
    if (list.some((x) => x.id === t.id)) continue;
    list.push({
      id: t.id, name: t.name, lang: t.lang || 'en_US', langLabel: t.langLabel || t.lang || 'en_US',
      category: t.category || 'MARKETING', label: t.label || t.name, about: t.about || '',
      params: Array.isArray(t.params) ? t.params : [], body: t.body || '', bodyZh: t.bodyZh || '',
      builtin: false, enabled: t.enabled !== false,
    });
  }
  return list.map((t) => ({ ...t, enabled: t.enabled !== false }));
}

/** 把 {{1}} 这类占位符换成实际值，用于界面预览与消息留痕 */
export function renderTemplate(body, params = []) {
  return String(body || '').replace(/\{\{\s*(\d+)\s*\}\}/g, (_, i) => {
    const v = params[Number(i) - 1];
    return v == null || v === '' ? `{{${i}}}` : String(v);
  });
}

export async function waSend({ to, text, cfg }) {
  if (!waConfigured(cfg)) {
    return { ok: false, error: 'WhatsApp 未配置：缺少 phoneNumberId 或 accessToken' };
  }
  const version = cfg.apiVersion || 'v21.0';
  const url = `https://graph.facebook.com/${version}/${cfg.phoneNumberId}/messages`;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.accessToken}` },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to,
        type: 'text',
        text: { preview_url: false, body: text },
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = json?.error?.message || `HTTP ${res.status}`;
      const code = json?.error?.code;
      // 131047 / 131026：超出 24 小时窗口，必须改用已审核的模板消息
      const windowClosed = code === 131047 || code === 470 || code === 131026;
      const hint = windowClosed
        ? '（客户最后一次发言已超过 24 小时，普通文本发不出去，需改用已审核的模板消息）'
        : '';
      return { ok: false, error: msg + hint, raw: json, code, needTemplate: windowClosed };
    }
    return { ok: true, id: json?.messages?.[0]?.id || '' };
  } catch (err) {
    return { ok: false, error: '网络错误：' + err.message };
  }
}

/**
 * 发模板消息（不受 24 小时窗口限制）
 * @param {{to:string, name:string, lang?:string, params?:string[], cfg:object}} p
 */
export async function waSendTemplate({ to, name, lang, params = [], cfg }) {
  if (!waConfigured(cfg)) {
    return { ok: false, error: 'WhatsApp 未配置：缺少 phoneNumberId 或 accessToken' };
  }
  if (!name) return { ok: false, error: '缺少模板名（需与 Meta 后台审核通过的模板一致）' };
  const version = cfg.apiVersion || 'v21.0';
  const url = `https://graph.facebook.com/${version}/${cfg.phoneNumberId}/messages`;
  const components = params.length
    ? [{ type: 'body', parameters: params.map((t) => ({ type: 'text', text: String(t ?? '') })) }]
    : undefined;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.accessToken}` },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to,
        type: 'template',
        template: {
          name,
          language: { code: lang || 'en_US' },
          ...(components ? { components } : {}),
        },
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const code = json?.error?.code;
      const msg = json?.error?.message || `HTTP ${res.status}`;
      const hint = TEMPLATE_ERROR_HINTS[code] ? `（${TEMPLATE_ERROR_HINTS[code]}）` : '';
      return { ok: false, error: msg + hint, raw: json, code };
    }
    return { ok: true, id: json?.messages?.[0]?.id || '' };
  } catch (err) {
    return { ok: false, error: '网络错误：' + err.message };
  }
}

/**
 * 发媒体消息（图片 / 视频 / 音频 / 文档 / 贴纸）
 * @param {{to:string, kind:string, link?:string, id?:string, caption?:string, filename?:string, voice?:boolean, cfg:object}} p
 *   link：可公开访问的 URL（本系统用 /media-public/... 的完整外网地址）
 *   id  ：已上传到 Meta 的 media id（比 link 更快，但要先走 upload）
 */
export async function waSendMedia({ to, kind, link, id, caption = '', filename, voice = false, cfg }) {
  if (!waConfigured(cfg)) {
    return { ok: false, error: 'WhatsApp 未配置：缺少 phoneNumberId 或 accessToken' };
  }
  const allowed = ['image', 'video', 'audio', 'document', 'sticker'];
  if (!allowed.includes(kind)) return { ok: false, error: `不支持的媒体类型：${kind}` };
  if (!link && !id) return { ok: false, error: '缺少媒体地址（link 或 id）' };

  const version = cfg.apiVersion || 'v21.0';
  const url = `https://graph.facebook.com/${version}/${cfg.phoneNumberId}/messages`;
  const body = { link, ...(id ? { id } : {}) };
  // 贴纸不能带 caption，音频也不支持，带上会被 Meta 拒
  if (caption && kind !== 'sticker' && kind !== 'audio') body.caption = caption;
  if (kind === 'document' && filename) body.filename = filename;
  if (kind === 'audio' && voice) body.voice = true;

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.accessToken}` },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to,
        type: kind,
        [kind]: body,
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const code = json?.error?.code;
      const msg = json?.error?.message || `HTTP ${res.status}`;
      const windowClosed = code === 131047 || code === 470 || code === 131026;
      const hints = {
        131053: '媒体上传失败，检查 link 是否能被 Meta 公网访问（需 https、无登录态）',
        131052: '媒体下载失败，Meta 拉不到这个 link',
        131051: '不支持的媒体类型',
      };
      const hint = windowClosed
        ? '（客户最后一次发言已超过 24 小时，普通消息发不出去，需改用已审核的模板消息）'
        : hints[code] ? `（${hints[code]}）` : '';
      return { ok: false, error: msg + hint, raw: json, code, needTemplate: windowClosed };
    }
    return { ok: true, id: json?.messages?.[0]?.id || '' };
  } catch (err) {
    return { ok: false, error: '网络错误：' + err.message };
  }
}

/** 发位置：不需要小程序或地图卡片，直接给经纬度 */
export async function waSendLocation({ to, lat, lng, name = '', address = '', cfg }) {
  if (!waConfigured(cfg)) {
    return { ok: false, error: 'WhatsApp 未配置：缺少 phoneNumberId 或 accessToken' };
  }
  if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) {
    return { ok: false, error: '经纬度不合法' };
  }
  const version = cfg.apiVersion || 'v21.0';
  const url = `https://graph.facebook.com/${version}/${cfg.phoneNumberId}/messages`;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.accessToken}` },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to,
        type: 'location',
        location: { latitude: Number(lat), longitude: Number(lng), name: name || undefined, address: address || undefined },
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, error: json?.error?.message || `HTTP ${res.status}`, raw: json, code: json?.error?.code };
    }
    return { ok: true, id: json?.messages?.[0]?.id || '' };
  } catch (err) {
    return { ok: false, error: '网络错误：' + err.message };
  }
}

/** 发名片（单个联系人） */
export async function waSendContact({ to, contacts = [], cfg }) {
  if (!waConfigured(cfg)) {
    return { ok: false, error: 'WhatsApp 未配置：缺少 phoneNumberId 或 accessToken' };
  }
  const list = (contacts || []).filter((c) => c && (c.phone || c.name));
  if (!list.length) return { ok: false, error: '缺少联系人信息' };
  const version = cfg.apiVersion || 'v21.0';
  const url = `https://graph.facebook.com/${version}/${cfg.phoneNumberId}/messages`;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.accessToken}` },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to,
        // WhatsApp Cloud API 只有复数类型 contacts，单个联系人也必须用 contacts
        type: 'contacts',
        contacts: list.map((c) => ({
          name: { formatted_name: c.name || String(c.phone || ''), first_name: (c.name || '').split(/\s+/)[0] || c.name || '' },
          phones: c.phone ? [{ phone: String(c.phone).replace(/[^\d+]/g, ''), type: 'CELL' }] : undefined,
          org: c.org ? { company: c.org } : undefined,
        })),
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, error: json?.error?.message || `HTTP ${res.status}`, raw: json, code: json?.error?.code };
    }
    return { ok: true, id: json?.messages?.[0]?.id || '' };
  } catch (err) {
    return { ok: false, error: '网络错误：' + err.message };
  }
}

/**
 * 发交互式消息（按钮 / 列表菜单）
 * - buttons：2–3 个快速回复按钮，每个标题 ≤ 20 字符
 * - list：{ button, title?, rows: [{ id?, title, description? }] }，最多 10 行
 */
export async function waSendInteractive({ to, body, footer = '', buttons = [], list = null, cfg }) {
  if (!waConfigured(cfg)) {
    return { ok: false, error: 'WhatsApp 未配置：缺少 phoneNumberId 或 accessToken' };
  }
  const text = String(body || '').trim();
  if (!text) return { ok: false, error: '交互消息的正文不能为空' };
  const btnTitles = (Array.isArray(buttons) ? buttons : []).map((b) => String(b || '').trim()).filter(Boolean);
  const rows = Array.isArray(list?.rows)
    ? list.rows.filter((r) => r && String(r.title || '').trim())
    : [];

  let interactive;
  if (rows.length) {
    if (rows.length > 10) return { ok: false, error: '列表菜单最多 10 行' };
    const bad = rows.find((r) => String(r.title).length > 24 || String(r.description || '').length > 72);
    if (bad) return { ok: false, error: '列表行标题需 ≤ 24 字符、说明需 ≤ 72 字符' };
    const listButton = String(list.button || 'Menu').slice(0, 20);
    interactive = {
      type: 'list',
      body: { text },
      action: {
        button: listButton,
        sections: [{
          title: String(list.title || 'Options').slice(0, 24),
          rows: rows.map((r, i) => ({
            id: String(r.id || `row_${i + 1}`).slice(0, 200),
            title: String(r.title).trim(),
            ...(r.description ? { description: String(r.description) } : {}),
          })),
        }],
      },
    };
  } else {
    if (btnTitles.length < 1 || btnTitles.length > 3) {
      return { ok: false, error: '按钮数量需为 1–3 个' };
    }
    const tooLong = btnTitles.find((t) => t.length > 20);
    if (tooLong) return { ok: false, error: `按钮标题需 ≤ 20 字符：「${tooLong}」超长` };
    interactive = {
      type: 'button',
      body: { text },
      action: {
        buttons: btnTitles.map((title, i) => ({
          type: 'reply',
          reply: { id: `btn_${i + 1}`, title },
        })),
      },
    };
  }
  if (footer) interactive.footer = { text: String(footer).slice(0, 60) };

  const version = cfg.apiVersion || 'v21.0';
  const url = `https://graph.facebook.com/${version}/${cfg.phoneNumberId}/messages`;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.accessToken}` },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to,
        type: 'interactive',
        interactive,
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const code = json?.error?.code;
      const msg = json?.error?.message || `HTTP ${res.status}`;
      const windowClosed = code === 131047 || code === 470 || code === 131026;
      const hint = windowClosed
        ? '（客户最后一次发言已超过 24 小时，普通消息发不出去，需改用已审核的模板消息）'
        : '';
      return { ok: false, error: msg + hint, raw: json, code, needTemplate: windowClosed };
    }
    return { ok: true, id: json?.messages?.[0]?.id || '' };
  } catch (err) {
    return { ok: false, error: '网络错误：' + err.message };
  }
}

/** 表情回应（对某条消息打 emoji） */
export async function waSendReaction({ to, targetMsgId, emoji, cfg }) {
  if (!waConfigured(cfg)) {
    return { ok: false, error: 'WhatsApp 未配置：缺少 phoneNumberId 或 accessToken' };
  }
  if (!targetMsgId) return { ok: false, error: '缺少目标消息 id' };
  const version = cfg.apiVersion || 'v21.0';
  const url = `https://graph.facebook.com/${version}/${cfg.phoneNumberId}/messages`;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.accessToken}` },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to,
        type: 'reaction',
        reaction: { message_id: targetMsgId, emoji: emoji || '' },
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: json?.error?.message || `HTTP ${res.status}`, raw: json };
    return { ok: true, id: json?.messages?.[0]?.id || '' };
  } catch (err) {
    return { ok: false, error: '网络错误：' + err.message };
  }
}

/** 已读回执：对方 IM 里看到「已读」靠这个，不是自动的 */
export async function waMarkRead({ messageId, cfg }) {
  if (!waConfigured(cfg) || !messageId) return { ok: false, error: '缺少配置或消息 id' };
  const version = cfg.apiVersion || 'v21.0';
  const url = `https://graph.facebook.com/${version}/${cfg.phoneNumberId}/messages`;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.accessToken}` },
      body: JSON.stringify({ messaging_product: 'whatsapp', status: 'read', message_id: messageId }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: json?.error?.message || `HTTP ${res.status}` };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: '网络错误：' + err.message };
  }
}

/** 把 webhook payload 解析成统一的 inbound 消息数组（全类型） */
export function parseWhatsApp(payload) {
  const out = [];
  for (const entry of payload?.entry || []) {
    for (const change of entry?.changes || []) {
      const v = change?.value || {};
      const contacts = v.contacts || [];
      const byWaId = (id) => contacts.find((c) => c.wa_id === id);

      // ① 状态回调（sent / delivered / read / failed）：不是消息，但要知道对方读没读
      for (const st of v.statuses || []) {
        out.push({
          channel: 'whatsapp',
          externalId: st.recipient_id || '',
          name: '',
          text: '',
          ts: st.timestamp ? new Date(Number(st.timestamp) * 1000).toISOString() : new Date().toISOString(),
          channelMsgId: '',
          kind: 'system',
          raw: { type: 'status' },
          statusUpdate: { id: st.id || '', status: st.status || '', recipient: st.recipient_id || '' },
        });
      }

      for (const msg of v.messages || []) {
        const contact = byWaId(msg.from);
        const base = {
          channel: 'whatsapp',
          externalId: msg.from,
          name: contact?.profile?.name || '',
          ts: msg.timestamp ? new Date(Number(msg.timestamp) * 1000).toISOString() : new Date().toISOString(),
          channelMsgId: msg.id || '',
          raw: msg,
        };
        const t = msg.type || 'unsupported';

        if (t === 'text') {
          out.push({ ...base, text: msg.text?.body || '', kind: 'text' });
        } else if (t === 'image' || t === 'video' || t === 'audio' || t === 'sticker') {
          const m = msg[t] || {};
          out.push({
            ...base,
            kind: t,
            text: '',
            caption: m.caption || '',
            media: { metaId: m.id, mime: m.mime_type || '', name: m.filename || '', kind: t },
          });
        } else if (t === 'document') {
          const m = msg.document || {};
          out.push({
            ...base,
            kind: 'document',
            text: '',
            caption: m.caption || '',
            media: { metaId: m.id, mime: m.mime_type || '', name: m.filename || 'document', kind: 'document' },
          });
        } else if (t === 'location' || t === 'live_location') {
          const l = msg.location || {};
          out.push({
            ...base,
            kind: 'location',
            text: '',
            location: {
              lat: l.latitude, lng: l.longitude, name: l.name || '', address: l.address || '',
              url: l.url || '', isLive: t === 'live_location' || !!l.live || !!l.is_live,
            },
          });
        } else if (t === 'contacts') {
          const list = (msg.contacts || []).map((c) => ({
            name: c.name?.formatted_name || [c.name?.first_name, c.name?.last_name].filter(Boolean).join(' ') || '',
            phone: c.phones?.[0]?.phone || '',
            org: c.org?.company || '',
          }));
          out.push({ ...base, kind: 'contacts', text: '', contacts: list });
        } else if (t === 'button') {
          out.push({ ...base, kind: 'button', text: msg.button?.text || '', payload: msg.button?.payload || '' });
        } else if (t === 'interactive') {
          const ir = msg.interactive || {};
          const reply = ir.button_reply || ir.list_reply || {};
          // 新版交互：Flow 提交（nfm_reply）与流程回复，取不到 title 时退回 response_json/正文里的有效文本
          let text = reply.title || '';
          let payload = reply.id || '';
          let caption = ir.type || '';
          if (!text && ir.nfm_reply) {
            const body = String(ir.nfm_reply.response_json || '');
            try {
              const obj = JSON.parse(body);
              text = obj?.title || obj?.text || obj?.response || body;
            } catch { text = body; }
            payload = ir.nfm_reply.name || '';
            caption = 'nfm_reply';
          } else if (!text && ir.flow_response) {
            const fr = ir.flow_response;
            text = fr.body || fr.name || '［Flow 回复］';
            payload = fr.response_json || '';
            caption = 'flow_response';
          }
          out.push({ ...base, kind: 'interactive', text: text || '［菜单选择］', payload, caption });
        } else if (t === 'reaction') {
          out.push({
            ...base,
            kind: 'reaction',
            text: msg.reaction?.emoji || '',
            reactionTo: msg.reaction?.message_id || '',
          });
        } else if (t === 'order') {
          const o = msg.order || {};
          const lines = (o.product_items || []).map((it) => `· ${it.product_retailer_id || ''} × ${it.quantity || 1}（${it.item_price || 0} ${o.currency || ''}）`);
          out.push({
            ...base,
            kind: 'order',
            text: [`［订单］${o.catalog_id ? '目录 ' + o.catalog_id : ''}`, ...lines].join('\n'),
            order: { catalogId: o.catalog_id || '', currency: o.currency || '', items: o.product_items || [], text: o.text || '' },
          });
        } else if (t === 'system') {
          out.push({ ...base, kind: 'system', text: msg.system?.body || '' });
        } else if (t === 'errors') {
          out.push({ ...base, kind: 'system', text: '［投递错误］' + (msg.errors?.[0]?.title || '') });
        } else {
          // 未覆盖的新类型：不静默丢弃，落一条占位，便于后续补实现
          out.push({ ...base, kind: 'unsupported', text: `［暂不支持的消息类型：${t}］`, caption: t });
        }
      }
    }
  }
  return out;
}
