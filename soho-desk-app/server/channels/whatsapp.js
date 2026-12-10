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

/** 把 webhook payload 解析成统一的 inbound 消息数组 */
export function parseWhatsApp(payload) {
  const out = [];
  for (const entry of payload?.entry || []) {
    for (const change of entry?.changes || []) {
      const v = change?.value || {};
      const contacts = v.contacts || [];
      for (const msg of v.messages || []) {
        if (msg.type !== 'text' && msg.type !== 'button' && msg.type !== 'interactive') continue;
        const text =
          msg.text?.body ||
          msg.button?.text ||
          msg.interactive?.button_reply?.title ||
          msg.interactive?.list_reply?.title ||
          '';
        const contact = contacts.find((c) => c.wa_id === msg.from);
        out.push({
          channel: 'whatsapp',
          externalId: msg.from,
          name: contact?.profile?.name || '',
          text,
          ts: msg.timestamp ? new Date(Number(msg.timestamp) * 1000).toISOString() : new Date().toISOString(),
          channelMsgId: msg.id || '',
          raw: msg,
        });
      }
    }
  }
  return out;
}
