/**
 * Meta Webhook：验证订阅 + 校验签名 + 收消息入库
 *
 * 验签策略（这里必须说清楚，否则线上会出安全事故）：
 * - 配了 appSecret：一律用 X-Hub-Signature-256 做 HMAC-SHA256 常量时间比对，不符直接 401
 * - 没配 appSecret：开发环境放行并打印告警；NODE_ENV=production 时直接 503 拒收
 *   ——「没配就跳过」等于把入库接口裸奔在公网上，任何人 POST 一条就能往你的聊天记录里塞内容
 */

import crypto from 'node:crypto';
import { db, save } from '../db/index.js';
import { fail, wrap } from '../lib/http.js';
import { ingestInbound } from '../services/inbound.js';
import { parseWhatsApp } from '../channels/whatsapp.js';
import { parseMessenger } from '../channels/messenger.js';
import { IS_PROD } from '../config.js';

function verifySignature(req, appSecret) {
  if (!appSecret) return { ok: !IS_PROD, skipped: true, reason: IS_PROD ? '未配置 App Secret（生产环境必须配置）' : '' };
  const sig = req.get('x-hub-signature-256') || '';
  if (!sig.startsWith('sha256=')) return { ok: false, reason: '缺少 X-Hub-Signature-256' };
  const expected = 'sha256=' + crypto.createHmac('sha256', appSecret)
    .update(req.rawBody || Buffer.from('')).digest('hex');
  const a = Buffer.from(sig), b = Buffer.from(expected);
  if (a.length !== b.length) return { ok: false, reason: '签名长度不符' };
  return crypto.timingSafeEqual(a, b) ? { ok: true } : { ok: false, reason: '签名校验失败' };
}

/** GET 订阅验证：Meta 会用 verify_token 回探 */
function webhookVerifier(cfgKey) {
  return (req, res) => {
    const cfg = db().settings.channels[cfgKey] || {};
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];
    if (!cfg.verifyToken) {
      console.warn(`[webhook:${cfgKey}] 未配置 verifyToken，验证失败`);
      return res.status(403).send('forbidden');
    }
    if (mode === 'subscribe' && token && token === cfg.verifyToken) {
      console.log(`[webhook:${cfgKey}] 验证通过`);
      return res.status(200).send(challenge);
    }
    console.warn(`[webhook:${cfgKey}] 验证失败 token=${token}`);
    return res.status(403).send('forbidden');
  };
}

/** 状态回执落到对应消息上，前端就能显示「已送达 / 已读」 */
function applyStatusUpdate(u) {
  if (!u?.id) return;
  const ids = String(u.id).split(',').filter(Boolean);
  let changed = false;
  for (const mid of ids) {
    const m = db().messages.find((x) => x.channelMsgId === mid || x.id === mid);
    if (!m) continue;
    if (m.status !== u.status) { m.status = u.status; changed = true; }
    if (u.status === 'read' && !m.readAt) { m.readAt = new Date().toISOString(); changed = true; }
  }
  if (changed) save();
}

/** 逐条入库：去重、状态回执、媒体下载都交给 ingestInbound / applyStatusUpdate */
async function ingestAll(items) {
  let fresh = 0;
  let dup = 0;
  let skipped = 0;
  for (const it of items) {
    if (it.statusUpdate) { applyStatusUpdate(it.statusUpdate); skipped++; continue; }
    if (it.kind === 'system' && !it.text) { skipped++; continue; }
    const r = await ingestInbound(it);
    if (r.duplicate) dup++; else fresh++;
  }
  return { received: fresh, duplicate: dup, skipped };
}

export function registerWebhookRoutes(app) {
  app.get('/webhooks/whatsapp', webhookVerifier('whatsapp'));
  app.get('/webhooks/messenger', webhookVerifier('messenger'));

  app.post('/webhooks/whatsapp', wrap(async (req, res) => {
    const cfg = db().settings.channels.whatsapp || {};
    const sig = verifySignature(req, cfg.appSecret);
    if (!sig.ok) return fail(res, sig.skipped ? 503 : 401, '验签未通过：' + sig.reason);
    if (sig.skipped) console.warn('[webhook:whatsapp] App Secret 未配置，已跳过验签（仅限开发环境）');
    const items = parseWhatsApp(req.body);
    const r = await ingestAll(items);
    res.status(200).json(r);
  }));

  app.post('/webhooks/messenger', wrap(async (req, res) => {
    const cfg = db().settings.channels.messenger || {};
    const sig = verifySignature(req, cfg.appSecret);
    if (!sig.ok) return fail(res, sig.skipped ? 503 : 401, '验签未通过：' + sig.reason);
    if (sig.skipped) console.warn('[webhook:messenger] App Secret 未配置，已跳过验签（仅限开发环境）');
    const items = parseMessenger(req.body);
    const r = await ingestAll(items);
    res.status(200).json(r);
  }));
}
