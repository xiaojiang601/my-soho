/** 设置写入：操作人、汇率、翻译、模型池、渠道凭证、卖方信息 */

import { db, touch } from '../db/index.js';
import { ok, wrap } from '../lib/http.js';
import { num } from '../lib/money.js';
import { ensureLlm, PRESETS, normalizeBaseUrl } from '../services/llm.js';
import { publicState } from '../services/stateView.js';

export function registerSettingsRoutes(app) {
  app.put('/api/settings', wrap((req, res) => {
    const b = req.body || {};
    const s = db().settings;

    if (b.owner) db().owner = b.owner;
    if (Array.isArray(b.owners) && b.owners.length) db().owners = b.owners.filter(Boolean);
    if (b.rates && typeof b.rates === 'object') {
      for (const [k, v] of Object.entries(b.rates)) if (num(v) > 0) db().rates[k] = num(v);
    }

    if (b.translate) {
      const t = b.translate;
      if (t.provider) s.translate.provider = t.provider;
      if (t.target) s.translate.target = t.target;
      if (t.outDefault) s.translate.outDefault = String(t.outDefault);
      if (typeof t.auto === 'boolean') s.translate.auto = t.auto;
      // 语音转文字配置（OpenAI 兼容的 /audio/transcriptions 端点）
      if (t.transcribe && typeof t.transcribe === 'object') {
        s.translate.transcribe ||= {};
        const tr = t.transcribe;
        if (tr.provider != null) s.translate.transcribe.provider = String(tr.provider).trim() === 'deepseek' ? 'deepseek' : 'compat';
        if (tr.baseUrl != null) s.translate.transcribe.baseUrl = String(tr.baseUrl).trim();
        if (tr.model != null) s.translate.transcribe.model = String(tr.model).trim();
        if (tr.apiKey != null) s.translate.transcribe.apiKey = String(tr.apiKey).trim();
        if (typeof tr.auto === 'boolean') s.translate.transcribe.auto = tr.auto;
      }
      if (t.llm) {
        if (t.llm.baseUrl != null) s.translate.llm.baseUrl = t.llm.baseUrl;
        if (t.llm.model != null) s.translate.llm.model = t.llm.model;
        if (t.llm.apiKey) s.translate.llm.apiKey = t.llm.apiKey;
        if (t.llm.apiKey === '') s.translate.llm.apiKey = '';
      }
      if (t.deepl) {
        if (t.deepl.endpoint != null) s.translate.deepl.endpoint = t.deepl.endpoint;
        if (t.deepl.apiKey) s.translate.deepl.apiKey = t.deepl.apiKey;
        if (t.deepl.apiKey === '') s.translate.deepl.apiKey = '';
      }
    }

    if (b.llm) {
      const L = ensureLlm(s);
      if (b.llm.active) L.active = String(b.llm.active);
      if (typeof b.llm.failover === 'boolean') L.failover = b.llm.failover;
      if (Array.isArray(b.llm.providers)) {
        for (const inc of b.llm.providers) {
          if (!inc || !inc.id) continue;
          let p = L.providers.find((x) => x.id === inc.id);
          if (!p) {
            const base = PRESETS[inc.id] || {};
            p = {
              id: inc.id, label: inc.label || base.label || inc.id,
              baseUrl: base.baseUrl || '', model: base.model || '', apiKey: '', enabled: true,
            };
            L.providers.push(p);
          }
          if (inc.label != null && inc.label !== '') p.label = inc.label;
          if (inc.baseUrl != null) p.baseUrl = normalizeBaseUrl(String(inc.baseUrl).trim(), '/chat/completions');
          if (inc.model != null) p.model = String(inc.model).trim();
          if (typeof inc.enabled === 'boolean') p.enabled = inc.enabled;
          if (typeof inc.apiKey === 'string') p.apiKey = inc.apiKey.trim();
        }
      }
      if (!L.providers.some((p) => p.id === L.active)) L.active = L.providers[0]?.id || '';
    }

    if (b.channels) {
      for (const key of ['whatsapp', 'messenger']) {
        if (!b.channels[key]) continue;
        // 前端回填的掩码值不覆盖真实凭证
        Object.assign(s.channels[key], Object.fromEntries(
          Object.entries(b.channels[key]).filter(([, v]) => v !== '••••••••'),
        ));
      }
    }

    // 跟进节奏（按阶段的天数）
    if (b.cadence && typeof b.cadence === 'object') {
      s.cadence ||= {};
      Object.entries(b.cadence).forEach(([k, v]) => {
        if (num(v) > 0) s.cadence[k] = num(v);
      });
    }
    // 提醒阈值
    if (b.reminders && typeof b.reminders === 'object') {
      s.reminders ||= {};
      const r = b.reminders;
      if (typeof r.enabled === 'boolean') s.reminders.enabled = r.enabled;
      if (typeof r.desktop === 'boolean') s.reminders.desktop = r.desktop;
      ['followDays', 'shipWarningDays', 'quoteExpireDays', 'replyHours', 'unreceivableDays'].forEach((k) => {
        if (r[k] != null && num(r[k]) >= 0) s.reminders[k] = num(r[k]);
      });
    }

    if (b.webhookBase != null) s.webhookBase = b.webhookBase;
    if (b.seller && typeof b.seller === 'object') s.seller = { ...(s.seller || {}), ...b.seller };
    if (typeof b.demo === 'boolean') s.demo = b.demo;

    touch();
    ok(res, publicState().settings);
  }));
}
