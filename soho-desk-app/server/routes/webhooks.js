/** Meta Webhook：验证订阅 + 校验签名 + 收消息入库 */

import crypto from 'node:crypto';
import { db } from '../db/index.js';
import { fail, wrap } from '../lib/http.js';
import { ingestInbound } from '../services/inbound.js';
import { parseWhatsApp } from '../channels/whatsapp.js';
import { parseMessenger } from '../channels/messenger.js';

/** X-Hub-Signature-256 校验；没配 App Secret 时跳过（本地联调） */
function verifySignature(req, appSecret) {
  if (!appSecret) return { ok: true, skipped: true };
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
    if (mode === 'subscribe' && token && token === cfg.verifyToken) {
      console.log(`[webhook:${cfgKey}] 验证通过`);
      return res.status(200).send(challenge);
    }
    console.warn(`[webhook:${cfgKey}] 验证失败 token=${token}`);
    return res.status(403).send('forbidden');
  };
}

export function registerWebhookRoutes(app) {
  app.get('/webhooks/whatsapp', webhookVerifier('whatsapp'));
  app.get('/webhooks/messenger', webhookVerifier('messenger'));

  app.post('/webhooks/whatsapp', wrap(async (req, res) => {
    const cfg = db().settings.channels.whatsapp || {};
    const sig = verifySignature(req, cfg.appSecret);
    if (!sig.ok) return fail(res, 401, '签名校验失败：' + sig.reason);
    const items = parseWhatsApp(req.body);
    for (const it of items) await ingestInbound(it);
    res.status(200).json({ received: items.length });
  }));

  app.post('/webhooks/messenger', wrap(async (req, res) => {
    const cfg = db().settings.channels.messenger || {};
    const sig = verifySignature(req, cfg.appSecret);
    if (!sig.ok) return fail(res, 401, '签名校验失败：' + sig.reason);
    const items = parseMessenger(req.body);
    for (const it of items) await ingestInbound(it);
    res.status(200).json({ received: items.length });
  }));
}
