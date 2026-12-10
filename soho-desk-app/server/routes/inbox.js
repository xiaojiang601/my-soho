/**
 * 多渠道收件箱：会话列表、发送（按对方语种翻译）、WhatsApp 模板消息、
 * 手动翻译 / 补译、关联客户、模拟入站。
 */

import { db, uid, nowISO, save, touch } from '../db/index.js';
import { ok, fail, wrap } from '../lib/http.js';
import { firstNameOf } from '../lib/text.js';
import { langLabel, detectByScript, alreadyIn } from '../services/lang.js';
import { translateAuto, providerState } from '../services/translate.js';
import { convView, convLang, findConv, findMsg } from '../services/conversation.js';
import { ingestInbound } from '../services/inbound.js';
import { waSend, waSendTemplate, resolveTemplates, renderTemplate } from '../channels/whatsapp.js';
import { fbSend } from '../channels/messenger.js';

export function registerInboxRoutes(app) {
  app.get('/api/inbox', wrap((req, res) => {
    const list = db().conversations.map(convView).sort((a, b) => String(b.lastAt).localeCompare(String(a.lastAt)));
    ok(res, list);
  }));

  app.get('/api/inbox/:id', wrap((req, res) => {
    const c = findConv(req.params.id);
    if (!c) return fail(res, 404, '会话不存在');
    c.unread = 0;
    save();
    return ok(res, {
      conversation: convView(c),
      messages: db().messages.filter((m) => m.convId === c.id).sort((a, b) => a.ts.localeCompare(b.ts)),
    });
  }));

  app.post('/api/inbox/:id/send', wrap(async (req, res) => {
    const c = findConv(req.params.id);
    if (!c) return fail(res, 404, '会话不存在');
    const text = String(req.body?.text || '').trim();
    if (!text) return fail(res, 400, '消息内容为空');

    // target：auto（默认，按对方语种）/ raw（不翻译，原样发）/ 具体语种码
    const asked = String(req.body?.target || 'auto');
    const peer = convLang(c);
    const target = asked === 'raw' ? '' : asked === 'auto' ? peer : asked;
    const targetLabel = langLabel(target);

    let sendText = text;
    let translation = null;
    if (target && !alreadyIn(text, target)) {
      const r = await translateAuto({ text, target, settings: db().settings });
      if (r.mocked) {
        return fail(res, 400, `翻译服务未配置 Key，没法译成${targetLabel}；请先在「设置」填 Key，或把发送语种切到「不翻译」`);
      }
      if (!r.ok) {
        return fail(res, 502, `译成${targetLabel}失败：${r.reason || '翻译服务不可用'}（可把发送语种切到「不翻译」直接发原文）`);
      }
      sendText = r.text;
      translation = {
        text: r.text, provider: r.provider, mocked: false, target,
        detected: r.detected || '', detectedLabel: r.detectedLabel || langLabel(r.detected),
        auto: true, ts: nowISO(),
      };
    }

    const chCfg = db().settings.channels;
    let result = { ok: false, error: '未知渠道' };
    // 发出去的是译文；原文只留在系统里
    if (c.channel === 'whatsapp') result = await waSend({ to: c.externalId, text: sendText, cfg: chCfg.whatsapp });
    else if (c.channel === 'messenger') result = await fbSend({ to: c.externalId, text: sendText, cfg: chCfg.messenger });
    else result = { ok: true, id: '', manual: true };

    const msg = {
      id: uid('m'), convId: c.id, dir: 'out', text,
      lang: detectByScript(text) || 'zh', ts: nowISO(),
      status: result.ok ? 'sent' : 'draft',
      channelMsgId: result.id || '',
      error: result.ok ? '' : result.error,
      translation,
      sentText: sendText !== text ? sendText : '',
      sendTarget: target || '',
      owner: db().owner,
    };
    db().messages.push(msg);
    c.lastAt = msg.ts;
    touch('message');
    return ok(res, {
      message: msg,
      delivered: result.ok,
      error: result.error || '',
      needTemplate: !!result.needTemplate,
      code: result.code || 0,
      target,
      targetLabel,
    });
  }));

  /** 发 WhatsApp 模板消息：不受 24 小时窗口限制，首触与窗口外唤回都走这里 */
  app.post('/api/inbox/:id/send-template', wrap(async (req, res) => {
    const c = findConv(req.params.id);
    if (!c) return fail(res, 404, '会话不存在');
    if (c.channel !== 'whatsapp') return fail(res, 400, '模板消息目前只支持 WhatsApp');

    const templates = resolveTemplates(db().settings);
    const t = templates.find((x) => x.id === req.body?.templateId || x.name === req.body?.templateId);
    if (!t) return fail(res, 404, '找不到该模板');
    if (t.enabled === false) return fail(res, 400, '该模板已被停用');

    const given = Array.isArray(req.body?.params) ? req.body.params : [];
    const seller = db().settings.seller || {};
    const customer = db().customers.find((x) => x.id === c.customerId);
    const params = t.params.map((p, i) => {
      const v = given[i];
      if (v != null && String(v).trim() !== '') return String(v).trim();
      if (p.key === 'contact') return firstNameOf(customer?.name || c.name || '');
      // 抬头末尾的点由模板里的标点负责，避免 "Co., Ltd.."
      if (p.key === 'company') return String(seller.name || '').replace(/[.．]\s*$/, '');
      return '';
    });
    const missing = t.params.filter((_, i) => !params[i]);
    if (missing.length) {
      return fail(res, 400, '以下变量不能为空：' + missing.map((p) => p.label).join('、'));
    }

    // 模板语言：默认用模板自己登记的 lang；前端可以按客户语种覆盖（Meta 后台必须有该语言版本）
    const askedLang = String(req.body?.lang || '').trim();
    const sendLang = /^[a-z]{2}(_[A-Z]{2})?$/.test(askedLang) ? askedLang : t.lang;

    const cfg = db().settings.channels.whatsapp;
    const result = await waSendTemplate({ to: c.externalId, name: t.name, lang: sendLang, params, cfg });

    const text = renderTemplate(t.body, params);
    const msg = {
      id: uid('m'), convId: c.id, dir: 'out', text, lang: sendLang.slice(0, 2), ts: nowISO(),
      status: result.ok ? 'sent' : 'draft',
      channelMsgId: result.id || '',
      error: result.ok ? '' : result.error,
      kind: 'template',
      templateId: t.id,
      templateName: t.name,
      templateLang: sendLang,
      params,
      // 模板自带中文对照，不必再花一次模型调用
      translation: t.bodyZh
        ? { text: renderTemplate(t.bodyZh, params), provider: 'template', target: 'zh', detected: t.lang.slice(0, 2), ts: nowISO() }
        : null,
      owner: db().owner,
    };
    db().messages.push(msg);
    c.lastAt = msg.ts;
    touch('message');
    return ok(res, { message: msg, delivered: result.ok, error: result.error || '', code: result.code || 0, lang: sendLang });
  }));

  app.post('/api/inbox/:id/read', wrap((req, res) => {
    const c = findConv(req.params.id);
    if (!c) return fail(res, 404, '会话不存在');
    c.unread = 0;
    touch();
    ok(res, { id: c.id });
  }));

  app.post('/api/inbox/:id/link', wrap((req, res) => {
    const c = findConv(req.params.id);
    if (!c) return fail(res, 404, '会话不存在');
    const id = req.body?.customerId || '';
    if (id && !db().customers.some((x) => x.id === id)) return fail(res, 400, '客户不存在');
    c.customerId = id;
    c.company = id ? (db().customers.find((x) => x.id === id)?.company || '') : '';
    touch();
    ok(res, convView(c));
  }));

  /** 翻译单条消息：入站译成中文，出站译成对方语种 */
  app.post('/api/messages/:id/translate', wrap(async (req, res) => {
    const m = findMsg(req.params.id);
    if (!m) return fail(res, 404, '消息不存在');
    const target = req.body?.target || (m.dir === 'in'
      ? (db().settings.translate.target || 'zh')
      : convLang(findConv(m.convId)));
    const r = await translateAuto({ text: m.text, target, settings: db().settings });
    if (!r.ok) return fail(res, 502, r.reason || '翻译失败');
    m.lang = r.detected && r.detected !== 'unknown' ? r.detected : m.lang;
    if (r.skipped) {
      m.translation = null;
      touch('message');
      return ok(res, { message: m, note: '原文已经是目标语言，无需翻译' });
    }
    m.translation = {
      text: r.text, provider: r.provider, mocked: !!r.mocked, target,
      detected: r.detected || '', detectedLabel: r.detectedLabel || langLabel(r.detected),
      auto: !req.body?.target, ts: nowISO(),
    };
    // 我方消息：翻译的是「已经发出去的原文」，译文若变了只更新记录，不重发
    if (m.dir === 'out' && m.sentText) m.sentText = r.text;
    touch('message');
    return ok(res, { message: m, note: r.reason || '' });
  }));

  /** 补译历史消息：没有译文或只有 MOCK 占位的入站消息重译一遍 */
  app.post('/api/messages/retranslate', wrap(async (req, res) => {
    const convId = req.body?.convId || '';
    const limit = Math.min(Number(req.body?.limit) || 20, 50);
    const st = providerState(db().settings);
    if (!st.configured) return fail(res, 400, '翻译服务未配置 Key，补译没有意义');

    const todo = db().messages
      .filter((m) => m.dir === 'in')
      .filter((m) => !convId || m.convId === convId)
      .filter((m) => !m.translation || m.translation.mocked)
      .sort((a, b) => String(b.ts).localeCompare(String(a.ts)))
      .slice(0, limit);

    let done = 0;
    const errors = [];
    for (const m of todo) {
      const target = db().settings.translate.target || 'zh';
      const r = await translateAuto({ text: m.text, target, settings: db().settings });
      if (r.ok) {
        m.lang = r.detected && r.detected !== 'unknown' ? r.detected : m.lang;
        if (r.skipped) {
          m.translation = null;
          done++;
          continue;
        }
        m.translation = {
          text: r.text, provider: r.provider, mocked: !!r.mocked, target,
          detected: r.detected || '', detectedLabel: r.detectedLabel || langLabel(r.detected), ts: nowISO(),
        };
        done++;
      } else if (errors.length < 3) {
        errors.push(r.reason);
      }
    }
    if (done) touch('message');
    return ok(res, { done, total: todo.length, errors });
  }));

  /** 手动注入一条入站消息（无公网 webhook 时用于联调 / 手工录对话） */
  app.post('/api/inbox/simulate', wrap(async (req, res) => {
    const b = req.body || {};
    const channel = b.channel === 'messenger' ? 'messenger' : 'whatsapp';
    const externalId = String(b.externalId || '').trim() || 'manual-' + uid();
    const text = String(b.text || '').trim();
    if (!text) return fail(res, 400, '消息内容为空');
    const msg = await ingestInbound({
      channel, externalId, name: b.name || '', text,
      ts: nowISO(), channelMsgId: 'sim_' + uid(),
    });
    ok(res, msg);
  }));
}
