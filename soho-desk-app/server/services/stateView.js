/**
 * 对外暴露的设置视图（publicState）：
 * 只把前端需要的字段发出去，API Key / App Secret 这类凭证一律用 hasXxx 标记代替。
 */

import path from 'node:path';
import { db } from '../db/index.js';
import { PORT } from '../config.js';
import { providerState, TARGETS } from './translate.js';
import { transcribeCfg } from './transcribe.js';
import { ensureLlm, isConfigured, PRESETS } from './llm.js';
import { resolveTemplates, waConfigured } from '../channels/whatsapp.js';
import { fbConfigured } from '../channels/messenger.js';
import { ensureAuth } from '../auth/password.js';
import { isCustomLogo, logoVersion } from './logo.js';
import { store } from '../db/index.js';

const storeInfo = () => store.info();

export function publicState() {
  const s = db().settings;
  const tr = providerState(s);

  return {
    owner: db().owner,
    owners: db().owners,
    rates: db().rates,
    customers: db().customers,
    pis: db().pis,
    quotes: db().quotes,
    settings: {
      translate: {
        provider: s.translate.provider,
        target: s.translate.target,
        auto: s.translate.auto,
        // 只暴露开关和是否已配置，不发出 API Key。
        transcribe: (() => {
          const c = transcribeCfg(s);
          const own = !!s.translate.transcribe?.apiKey;
          return {
            auto: c.auto,
            provider: c.provider,
            baseUrl: s.translate.transcribe?.baseUrl || '',
            model: s.translate.transcribe?.model || '',
            hasKey: !!c.apiKey,
            hasOwnKey: own,
            usingPoolKey: !own && !!c.apiKey,
          };
        })(),
        configured: tr.configured,
        label: tr.label,
        targets: TARGETS,
        // 我方发送语种的默认值：auto=跟随对方语种，raw=不翻译，其余为语种码
        outDefault: s.translate.outDefault || 'auto',
        llm: {
          baseUrl: s.translate.llm?.baseUrl || '',
          model: s.translate.llm?.model || '',
          hasKey: !!s.translate.llm?.apiKey,
        },
        deepl: { endpoint: s.translate.deepl?.endpoint || '', hasKey: !!s.translate.deepl?.apiKey },
      },
      llm: (() => {
        const L = ensureLlm(s);
        return {
          active: L.active,
          failover: L.failover !== false,
          presets: Object.entries(PRESETS).map(([id, v]) => ({ id, label: v.label, baseUrl: v.baseUrl, model: v.model })),
          providers: L.providers.map((p) => ({
            id: p.id,
            label: p.label,
            baseUrl: p.baseUrl || '',
            model: p.model || '',
            enabled: p.enabled !== false,
            hasKey: !!p.apiKey,
            configured: isConfigured(p),
          })),
        };
      })(),
      channels: {
        whatsapp: {
          configured: waConfigured(s.channels.whatsapp),
          phoneNumberId: s.channels.whatsapp.phoneNumberId || '',
          businessAccountId: s.channels.whatsapp.businessAccountId || '',
          verifyToken: s.channels.whatsapp.verifyToken || '',
          apiVersion: s.channels.whatsapp.apiVersion || 'v21.0',
          hasToken: !!s.channels.whatsapp.accessToken,
          hasAppSecret: !!s.channels.whatsapp.appSecret,
          templates: resolveTemplates(s),
        },
        messenger: {
          configured: fbConfigured(s.channels.messenger),
          pageId: s.channels.messenger.pageId || '',
          verifyToken: s.channels.messenger.verifyToken || '',
          apiVersion: s.channels.messenger.apiVersion || 'v21.0',
          hasToken: !!s.channels.messenger.pageAccessToken,
          hasAppSecret: !!s.channels.messenger.appSecret,
        },
      },
      cadence: s.cadence || {},
      reminders: s.reminders || {},
      storage: (() => {
        try { return storeInfo(); } catch { return { engine: 'sqlite' }; }
      })(),
      webhookBase: s.webhookBase || '',
      seller: s.seller || {},
      // logo 由服务端文件提供（可用 /api/brand/logo 取），版本号用 mtime，换图后前端自动破缓存
      brand: { logoVersion: logoVersion(), logoCustom: isCustomLogo() },
      demo: !!s.demo,
      auth: (() => {
        const a = ensureAuth(s);
        return { username: a.username, defaultPassword: !!a.defaultPassword, updatedAt: a.updatedAt || '' };
      })(),
    },
    env: {
      port: PORT,
      dbPath: path.relative(process.cwd(), path.resolve('data/db.json')),
      node: process.version,
    },
  };
}
