/**
 * 多渠道收件箱：会话列表、发送（按对方语种翻译）、WhatsApp 模板消息、
 * 手动翻译 / 补译、关联客户、模拟入站、多媒体消息（图片/视频/语音/文件/位置/名片）。
 */

import {personalWA} from '../channels/whatsappWeb.js';
import fs from 'node:fs';
import path from 'node:path';
import { db, uid, nowISO, save, touch } from '../db/index.js';
import { ok, fail, wrap } from '../lib/http.js';
import { firstNameOf } from '../lib/text.js';
import { langLabel, detectByScript, alreadyIn } from '../services/lang.js';
import { translateAuto, providerState } from '../services/translate.js';
import { convView, convLang, findConv, findMsg } from '../services/conversation.js';
import { ingestInbound } from '../services/inbound.js';
import { EXT_MIME, kindOfExt, capabilitiesOf, humanSize, KINDS } from '../services/msgTypes.js';
import { saveMedia, findMedia, mediaAbsPath, publicPath, publicToken, downloadMetaMedia, downloadRemoteMedia } from '../services/media.js';
import { waSend, waSendTemplate, waSendMedia, waSendLocation, waSendContact, waSendReaction, waSendInteractive, resolveTemplates, renderTemplate } from '../channels/whatsapp.js';
import { transcribeMessage, transcribeReady } from '../services/transcribe.js';
import { resolveFfmpeg, transcodeToOggOpus, looksLikeOggAudio } from '../services/audio.js';
import { fbSend, fbSendMedia, fbSendLocation, fbSendContact } from '../channels/messenger.js';

/** 外网可访问的基地址：优先用设置里的 webhookBase，其次请求头 */
function publicBase(req) {
  const saved = String(db().settings.webhookBase || '').trim().replace(/\/+$/, '');
  if (saved) return saved;
  const proto = String(req.get('x-forwarded-proto') || req.protocol || 'http').split(',')[0].trim();
  const host = String(req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
  return `${proto}://${host}`;
}

export function registerInboxRoutes(app) {
  app.get('/api/inbox', wrap((req, res) => {
    const list = db().conversations.map(convView).sort((a, b) => String(b.lastAt).localeCompare(String(a.lastAt)));
    ok(res, list);
  }));

  /** 各渠道支持哪些消息类型：前端工具栏据此决定按钮是否出现 */
  app.get('/api/inbox/capabilities', wrap((req, res) => {
    const ch = String(req.query.channel || 'whatsapp');
    ok(res, { channel: ch, kinds: KINDS, ...capabilitiesOf(ch) });
  }));

  /** 转写服务是否已配置（静态段，必须在 /:id 之前注册，否则被当会话 id 拦截） */
  app.get('/api/inbox/transcribe-status', wrap((req, res) => {
    ok(res, { ready: transcribeReady(db().settings) });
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
      const r = await translateAuto({ text, target, settings: db().settings, feature: 'translate:send' });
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
    if (c.channel === 'waweb') result = await personalWA.send(c,sendText);
    else if (c.channel === 'whatsapp') result = await waSend({ to: c.externalId, text: sendText, cfg: chCfg.whatsapp });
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

  /**
   * 发媒体消息（图片 / 视频 / 语音 / 文件 / 贴纸）
   * body: { mediaId | data(base64)+name, kind?, caption?, voice?, target? }
   * caption 走与文本相同的翻译链路：中文原文译成对方语种后发出。
   */
  app.post('/api/inbox/:id/send-media', wrap(async (req, res) => {
    const c = findConv(req.params.id);
    if (!c) return fail(res, 404, '会话不存在');
    const b = req.body || {};
    const cap = capabilitiesOf(c.channel);

    // ① 拿到媒体：已上传的 mediaId，或现场 base64
    let m = b.mediaId ? findMedia(b.mediaId) : null;
    if (!m) {
      const b64 = String(b.data || '').replace(/^data:[^;]+;base64,/, '');
      if (!b64) return fail(res, 400, '缺少媒体（mediaId 或 data）');
      const ext = path.extname(String(b.name || '')).toLowerCase();
      if (!EXT_MIME[ext]) return fail(res, 400, `不支持的文件类型 ${ext || '(无扩展名)'}`);
      // 类型以扩展名为准（只有贴纸允许复用 .webp/.png 图片格式），避免客户端传错 kind 导致 Meta 拒收
      const trueKind = kindOfExt(ext);
      const kind = b.kind === 'sticker' && trueKind === 'image' ? 'sticker' : trueKind;
      if (!cap[kind]) return fail(res, 400, `${c.channel} 不支持发送${KINDS[kind]?.label || kind}`);
      const buf = Buffer.from(b64, 'base64');
      try {
        m = saveMedia({ buf, name: b.name, mime: EXT_MIME[ext], kind, convId: c.id, origin: 'out' });
      } catch (err) {
        return fail(res, 400, err.message);
      }
    }
    const storedKind = String(m.kind || kindOfExt(path.extname(m.name || '').toLowerCase()) || 'document');
    // 贴纸允许复用图片文件（webp/png），其余以文件实际类型为准
    const kind = b.kind === 'sticker' && storedKind === 'image' ? 'sticker' : storedKind;
    if (!cap[kind]) return fail(res, 400, `${c.channel} 不支持发送${KINDS[kind]?.label || kind}`);

    // ①.5 音频准备：有 ffmpeg 时统一自动转成 OGG/Opus（语音条必须是 ogg+opus）；
    //      没有 ffmpeg 时，语音模式只放行已是 OGG 容器的文件，普通音频放行 WhatsApp 原生支持的格式。
    const wantVoice = !!b.voice && kind === 'audio';
    // 仅 WhatsApp 需要 OGG/Opus 语音条；Messenger 音频走它自己的格式校验，不做转码
    if (kind === 'audio' && c.channel === 'whatsapp') {
      const alreadyOgg = looksLikeOggAudio(m.name, m.mime);
      const ffmpeg = await resolveFfmpeg();
      if (ffmpeg) {
        let audioBuf;
        try {
          audioBuf = fs.readFileSync(mediaAbsPath(m));
        } catch (err) {
          return fail(res, 400, '读取音频文件失败：' + err.message);
        }
        const conv = await transcodeToOggOpus(audioBuf, { voice: wantVoice });
        if (conv.ok) {
          try {
            const base = String(m.name || 'audio').replace(/\.[^.]+$/, '');
            m = saveMedia({
              buf: conv.buf, name: `${base}.ogg`, mime: 'audio/ogg', kind: 'audio',
              convId: c.id, origin: 'out',
            });
          } catch (err) {
            return fail(res, 400, err.message);
          }
        } else if (!alreadyOgg) {
          return fail(res, 400, `音频转码为 OGG/Opus 失败：${conv.error}`);
        }
      } else if (!alreadyOgg) {
        const ext = path.extname(String(m.name || '')).toLowerCase();
        const sendableAsFile = !wantVoice && ['.mp3', '.m4a', '.aac', '.amr'].includes(ext);
        if (!sendableAsFile) {
          return fail(res, 400, wantVoice
            ? '语音消息需要 OGG/Opus 编码，但服务端没有可用的 ffmpeg 自动转码；可取消「作为语音消息发送」按原格式发，或安装 ffmpeg / 执行 npm install ffmpeg-static'
            : '该音频需要转成 OGG/Opus 才能发送，但服务端没有可用的 ffmpeg；请安装 ffmpeg 或执行 npm install ffmpeg-static');
        }
      }
    }

    // ② caption 翻译
    const rawCap = String(b.caption || '').trim();
    let sendCap = rawCap;
    let translation = null;
    const asked = String(b.target || 'auto');
    const target = asked === 'raw' ? '' : asked === 'auto' ? convLang(c) : asked;
    if (rawCap && target && !alreadyIn(rawCap, target)) {
      const r = await translateAuto({ text: rawCap, target, settings: db().settings, feature: 'translate:send-media' });
      if (r.mocked) return fail(res, 400, `翻译服务未配置 Key，没法译成${langLabel(target)}；可把发送语种切到「不翻译」`);
      if (!r.ok) return fail(res, 502, `译成${langLabel(target)}失败：${r.reason || '翻译服务不可用'}`);
      sendCap = r.text;
      translation = {
        text: r.text, provider: r.provider, mocked: false, target,
        detected: r.detected || '', detectedLabel: r.detectedLabel || langLabel(r.detected),
        auto: true, ts: nowISO(),
      };
    }

    // ③ 发送
    const chCfg = db().settings.channels;
    let result = { ok: false, error: '未知渠道' };
    if (c.channel === 'waweb') result = await personalWA.send(c,sendCap,m,kind,b.voice);
    else if (c.channel === 'whatsapp') {
      const link = `${publicBase(req)}${publicPath(m)}`;
      result = await waSendMedia({
        to: c.externalId, kind, link, caption: sendCap,
        filename: kind === 'document' ? m.name : undefined,
        voice: wantVoice,
        cfg: chCfg.whatsapp,
      });
    } else if (c.channel === 'messenger') {
      const link = `${publicBase(req)}${publicPath(m)}`;
      result = await fbSendMedia({ to: c.externalId, kind, url: link, caption: sendCap, cfg: chCfg.messenger });
    } else {
      result = { ok: true, id: '', manual: true };
    }

    const label = {
      image: '［图片］', video: '［视频］', audio: '［语音］', document: '［文件］', sticker: '［贴纸］',
    }[kind] || '［附件］';
    const msg = {
      id: uid('m'), convId: c.id, dir: 'out', kind,
      text: rawCap || `${label}${m.name}`,
      caption: rawCap,
      lang: detectByScript(rawCap) || 'zh', ts: nowISO(),
      status: result.ok ? 'sent' : 'draft',
      channelMsgId: result.id || '',
      error: result.ok ? '' : result.error,
      mediaId: m.id, mediaName: m.name, mediaMime: m.mime, mediaSize: m.size,
      translation, sentText: sendCap !== rawCap ? sendCap : '', sendTarget: target || '',
      owner: db().owner,
    };
    db().messages.push(msg);
    m.msgId = msg.id;
    c.lastAt = msg.ts;
    touch('message');
    return ok(res, {
      message: msg, delivered: result.ok, error: result.error || '',
      needTemplate: !!result.needTemplate, code: result.code || 0, target,
    });
  }));

  /** 发位置 */
  app.post('/api/inbox/:id/send-location', wrap(async (req, res) => {
    const c = findConv(req.params.id);
    if (!c) return fail(res, 404, '会话不存在');
    const b = req.body || {};
    if(c.channel==='waweb')return fail(res,400,'扫码渠道暂不支持发送位置');
    const lat = Number(b.lat), lng = Number(b.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return fail(res, 400, '经纬度不合法');
    const loc = { lat, lng, name: String(b.name || '').trim(), address: String(b.address || '').trim() };

    const chCfg = db().settings.channels;
    let result;
    if (c.channel === 'whatsapp') result = await waSendLocation({ to: c.externalId, ...loc, cfg: chCfg.whatsapp });
    else if (c.channel === 'messenger') result = await fbSendLocation({ to: c.externalId, ...loc, cfg: chCfg.messenger });
    else result = { ok: true, id: '', manual: true };

    const msg = {
      id: uid('m'), convId: c.id, dir: 'out', kind: 'location',
      text: `📍 ${loc.name || '位置'}${loc.address ? ' · ' + loc.address : ''}\n${lat},${lng}`,
      location: loc, lang: 'zh', ts: nowISO(),
      status: result.ok ? 'sent' : 'draft',
      channelMsgId: result.id || '', error: result.ok ? '' : result.error,
      translation: null, owner: db().owner,
    };
    db().messages.push(msg);
    c.lastAt = msg.ts;
    touch('message');
    return ok(res, { message: msg, delivered: result.ok, error: result.error || '' });
  }));

  /** 发名片 */
  app.post('/api/inbox/:id/send-contact', wrap(async (req, res) => {
    const c = findConv(req.params.id);
    if (!c) return fail(res, 404, '会话不存在');
    if(c.channel==='waweb')return fail(res,400,'扫码渠道暂不支持发送名片');
    const list = (Array.isArray(req.body?.contacts) ? req.body.contacts : [])
      .map((x) => ({ name: String(x?.name || '').trim(), phone: String(x?.phone || '').trim(), org: String(x?.org || '').trim() }))
      .filter((x) => x.name || x.phone);
    if (!list.length) return fail(res, 400, '至少填一个联系人（姓名或电话）');

    const chCfg = db().settings.channels;
    let result;
    if (c.channel === 'whatsapp') result = await waSendContact({ to: c.externalId, contacts: list, cfg: chCfg.whatsapp });
    else if (c.channel === 'messenger') result = await fbSendContact({ to: c.externalId, contacts: list, cfg: chCfg.messenger });
    else result = { ok: true, id: '', manual: true };

    const msg = {
      id: uid('m'), convId: c.id, dir: 'out', kind: list.length > 1 ? 'contacts' : 'contact',
      text: list.map((x) => `👤 ${x.name || '联系人'}${x.phone ? ' · ' + x.phone : ''}${x.org ? ' · ' + x.org : ''}`).join('\n'),
      contacts: list, lang: 'zh', ts: nowISO(),
      status: result.ok ? 'sent' : 'draft',
      channelMsgId: result.id || '', error: result.ok ? '' : result.error,
      translation: null, owner: db().owner,
    };
    db().messages.push(msg);
    c.lastAt = msg.ts;
    touch('message');
    return ok(res, { message: msg, delivered: result.ok, error: result.error || '' });
  }));

  /**
   * 发交互式菜单（仅 WhatsApp）
   * body: { body, footer?, buttons?: string[1..3], list?: { button, title?, rows: [{ id?, title, description? }] }, target? }
   */
  app.post('/api/inbox/:id/send-interactive', wrap(async (req, res) => {
    const c = findConv(req.params.id);
    if (!c) return fail(res, 404, '会话不存在');
    if (c.channel !== 'whatsapp') return fail(res, 400, '交互式菜单目前只支持 WhatsApp');
    const b = req.body || {};
    const bodyRaw = String(b.body || '').trim();
    if (!bodyRaw) return fail(res, 400, '交互消息正文不能为空');
    const buttons = (Array.isArray(b.buttons) ? b.buttons : [])
      .map((x) => String(x || '').trim()).filter(Boolean).slice(0, 3);
    const list = b.list && typeof b.list === 'object' && Array.isArray(b.list.rows) ? b.list : null;

    // 正文复用发送翻译链路（默认不翻译，按钮/菜单文案由用户按目标语言自行填写）
    const asked = String(b.target || 'raw');
    const target = asked === 'raw' ? '' : asked === 'auto' ? convLang(c) : asked;
    let sendBody = bodyRaw;
    let translation = null;
    if (target && !alreadyIn(bodyRaw, target)) {
      const r = await translateAuto({ text: bodyRaw, target, settings: db().settings, feature: 'translate:send' });
      if (r.mocked) return fail(res, 400, `翻译服务未配置 Key，没法译成${langLabel(target)}；可把发送语种切到「不翻译」`);
      if (!r.ok) return fail(res, 502, `译成${langLabel(target)}失败：${r.reason || '翻译服务不可用'}`);
      sendBody = r.text;
      translation = {
        text: r.text, provider: r.provider, mocked: false, target,
        detected: r.detected || '', detectedLabel: r.detectedLabel || langLabel(r.detected), auto: true, ts: nowISO(),
      };
    }

    const result = await waSendInteractive({
      to: c.externalId, body: sendBody, footer: String(b.footer || '').trim(),
      buttons, list, cfg: db().settings.channels.whatsapp,
    });

    const msg = {
      id: uid('m'), convId: c.id, dir: 'out', kind: 'interactive',
      text: bodyRaw, lang: detectByScript(bodyRaw) || 'zh', ts: nowISO(),
      ...(buttons.length ? { buttons } : {}),
      ...(list ? { list } : {}),
      ...(String(b.footer || '').trim() ? { footer: String(b.footer).trim() } : {}),
      status: result.ok ? 'sent' : 'draft',
      channelMsgId: result.id || '',
      error: result.ok ? '' : result.error,
      translation, sentText: sendBody !== bodyRaw ? sendBody : '', sendTarget: target || '',
      owner: db().owner,
    };
    db().messages.push(msg);
    c.lastAt = msg.ts;
    touch('message');
    return ok(res, {
      message: msg, delivered: result.ok, error: result.error || '',
      needTemplate: !!result.needTemplate, code: result.code || 0, target,
    });
  }));

  /** 重新下载入站媒体（webhook 阶段下载失败时手动重试） */
  app.post('/api/messages/:id/download-media', wrap(async (req, res) => {
    const m = findMsg(req.params.id);
    if (!m) return fail(res, 404, '消息不存在');
    if (m.mediaId && findMedia(m.mediaId)) return ok(res, { message: m, already: true });
    if (!m.mediaMetaId && !m.mediaUrl) return fail(res, 400, '这条消息没有可重新下载的媒体来源');
    const conv = findConv(m.convId);
    const channel = conv?.channel || 'whatsapp';
    const cfg = db().settings.channels?.[channel] || {};
    const r = m.mediaMetaId
      ? await downloadMetaMedia({ mediaId: m.mediaMetaId, cfg }).catch((e) => ({ ok: false, error: e.message }))
      : await downloadRemoteMedia({ url: m.mediaUrl, cfg });
    if (!r.ok || !r.buf?.length) return fail(res, 502, r.error || '媒体下载失败');
    let rec;
    try {
      rec = saveMedia({
        buf: r.buf, name: m.mediaName || `${m.kind}-${m.id}`, mime: r.mime || m.mediaMime || '',
        kind: m.kind, convId: m.convId, msgId: m.id, origin: 'in',
        extra: { ...(m.mediaMetaId ? { metaId: m.mediaMetaId } : { sourceUrl: m.mediaUrl }) },
      });
    } catch (err) {
      return fail(res, 400, err.message);
    }
    m.mediaId = rec.id;
    m.mediaName = rec.name;
    m.mediaMime = rec.mime;
    m.mediaSize = rec.size;
    touch('message');
    return ok(res, { message: m, media: rec });
  }));

  /** 语音转文字：只处理 kind==='audio' 且有文件本体的消息 */
  app.post('/api/messages/:id/transcribe', wrap(async (req, res) => {
    const r = await transcribeMessage(req.params.id, db().settings, 'transcribe:manual');
    if (!r.ok && r.needConfig) return fail(res, 400, r.reason);
    if (!r.ok) return fail(res, 502, r.reason);
    if (!r.cached) {
      touch('message');
      return ok(res, { message: findMsg(req.params.id), result: r });
    }
    return ok(res, { message: findMsg(req.params.id), result: r, cached: true });
  }));

  /** 对某条入站消息回一个表情（仅 WhatsApp 支持） */
  app.post('/api/messages/:id/reaction', wrap(async (req, res) => {
    const m = findMsg(req.params.id);
    if (!m) return fail(res, 404, '消息不存在');
    const c = findConv(m.convId);
    if (!c) return fail(res, 404, '会话不存在');
    if (c.channel !== 'whatsapp') return fail(res, 400, 'Messenger 不支持消息表情回应');
    if (!m.channelMsgId) return fail(res, 400, '这条消息没有渠道消息 id，无法回应');
    const emoji = String(req.body?.emoji || '').trim();
    const r = await waSendReaction({
      to: c.externalId, targetMsgId: m.channelMsgId, emoji, cfg: db().settings.channels.whatsapp,
    });
    if (!r.ok) return fail(res, 502, r.error);
    m.myReaction = emoji;
    touch('message');
    return ok(res, { id: m.id, emoji });
  }));

  /** 上传媒体（先传再用 mediaId 发，便于前端预览与复用） */
  app.post('/api/inbox/media', wrap((req, res) => {
    const b = req.body || {};
    const name = String(b.name || '');
    const ext = path.extname(name).toLowerCase();
    if (!EXT_MIME[ext]) return fail(res, 400, `不支持的文件类型 ${ext || '(无扩展名)'}`);
    const b64 = String(b.data || '').replace(/^data:[^;]+;base64,/, '');
    if (!b64) return fail(res, 400, '文件内容为空');
    // 类型以扩展名为准；只有显式指定 sticker 且文件是图片格式时按贴纸存
    const trueKind = kindOfExt(ext);
    const kind = b.kind === 'sticker' && trueKind === 'image' ? 'sticker' : trueKind;
    try {
      const m = saveMedia({
        buf: Buffer.from(b64, 'base64'), name, mime: EXT_MIME[ext], kind,
        convId: String(b.convId || ''), origin: 'out',
      });
      touch('message');
      return ok(res, { ...m, sizeText: humanSize(m.size), url: `/api/media/${m.id}/raw`, publicUrl: publicPath(m) });
    } catch (err) {
      return fail(res, 400, err.message);
    }
  }));

  /** 登录态下取媒体原件（前端 <img>/<audio> 用） */
  app.get('/api/media/:id/raw', wrap((req, res) => {
    const m = findMedia(req.params.id);
    if (!m) return fail(res, 404, '媒体不存在');
    const abs = mediaAbsPath(m);
    if (!abs || !fs.existsSync(abs)) return fail(res, 404, '文件已丢失');
    res.setHeader('Content-Type', m.mime || 'application/octet-stream');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    // 图片/音视频内联显示；其余按附件下载
    const inline = /^(image|video|audio)\//.test(m.mime || '');
    res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(m.name)}`);
    fs.createReadStream(abs).pipe(res);
  }));

  /** 公开访问媒体（Meta 抓取用）：靠 token 鉴权，不需要登录 */
  app.get('/media-public/:id/:token', wrap((req, res) => {
    const m = findMedia(req.params.id);
    if (!m || findConv(m.convId)?.channel==='waweb' || publicToken(m.id) !== String(req.params.token)) return fail(res, 404, 'Not found');
    const abs = mediaAbsPath(m);
    if (!abs || !fs.existsSync(abs)) return fail(res, 404, 'Not found');
    res.setHeader('Content-Type', m.mime || 'application/octet-stream');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(m.name)}`);
    fs.createReadStream(abs).pipe(res);
  }));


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
    const r = await translateAuto({ text: m.text, target, settings: db().settings, feature: 'translate:manual' });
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
      const r = await translateAuto({ text: m.text, target, settings: db().settings, feature: 'translate:retranslate' });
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

  /**
   * 手动注入一条入站消息（无公网 webhook 时用于联调 / 手工录对话）
   * 支持 kind：text / image / video / audio / document / sticker / location / contact / button / interactive
   */
  app.post('/api/inbox/simulate', wrap(async (req, res) => {
    const b = req.body || {};
    const channel = b.channel === 'messenger' ? 'messenger' : 'whatsapp';
    const externalId = String(b.externalId || '').trim() || 'manual-' + uid();
    const kind = String(b.kind || 'text');
    const text = String(b.text || '').trim();
    if (kind === 'text' && !text) return fail(res, 400, '消息内容为空');
    if ((kind === 'button' || kind === 'interactive') && !text) return fail(res, 400, '按钮/菜单回复内容为空');

    let media = null;
    let location = null;
    let contacts = null;
    if (kind === 'location') {
      const lat = Number(b.lat), lng = Number(b.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return fail(res, 400, '经纬度不合法');
      location = { lat, lng, name: String(b.name || ''), address: String(b.address || '') };
    } else if (kind === 'contact' || kind === 'contacts') {
      contacts = [{ name: String(b.name || '联系人'), phone: String(b.phone || ''), org: String(b.org || '') }];
    } else if (['image', 'video', 'audio', 'document', 'sticker'].includes(kind)) {
      // 贴纸也带文件本体（webp/png），不能排除在外
      const b64 = String(b.data || '').replace(/^data:[^;]+;base64,/, '');
      if (b64) {
        media = { buf: Buffer.from(b64, 'base64'), name: b.fileName || `${kind}-sim`, mime: String(b.mime || ''), kind };
      } else if (kind !== 'sticker') {
        return fail(res, 400, '媒体消息需要上传文件内容');
      }
    }

    const msg = await ingestInbound({
      channel, externalId, name: b.name || '', text, kind,
      caption: String(b.caption || ''), media, location, contacts,
      ts: nowISO(), channelMsgId: 'sim_' + uid(),
    });
    ok(res, msg);
  }));
}
