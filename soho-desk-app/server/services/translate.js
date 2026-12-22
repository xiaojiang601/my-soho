/**
 * 翻译服务：provider 抽象
 * - llm   : 任意 OpenAI 兼容 /chat/completions（OpenAI / DeepSeek / Moonshot / 通义 / 本地 vLLM 等）
 * - deepl : DeepL API（Free 或 Pro endpoint）
 * - mock  : 未配置 key 时的占位实现，输出会显式带 [MOCK] 前缀，绝不伪装成真实译文
 *
 * 统一入口 translateAuto：一次调用同时完成「识别源语言」+「翻译」，收到消息即可自动出中文。
 */

import { chat, hasLlm, activeProvider } from './llm.js';
import { detectByScript, langLabel, alreadyIn, LATIN_LANGS } from './lang.js';
import { recordAiUsage } from './aiUsage.js';

/**
 * 语种代码 → 英文名：喂给模型的 prompt 用。
 * 覆盖外贸常见买家语种，不能只留 en/zh —— 对方说西语就该译成西语。
 */
const LANG_NAMES = {
  zh: 'Simplified Chinese', en: 'English', es: 'Spanish', fr: 'French',
  de: 'German', ar: 'Arabic', pt: 'Portuguese', ru: 'Russian', ja: 'Japanese',
  ko: 'Korean', it: 'Italian', nl: 'Dutch', tr: 'Turkish', pl: 'Polish',
  vi: 'Vietnamese', id: 'Indonesian', th: 'Thai', hi: 'Hindi', he: 'Hebrew',
  el: 'Greek', uk: 'Ukrainian', cs: 'Czech', ro: 'Romanian', hu: 'Hungarian',
  sv: 'Swedish', da: 'Danish', ms: 'Malay', tl: 'Filipino', fa: 'Persian',
};

export const TARGETS = Object.keys(LANG_NAMES);

const TIMEOUT = 20000;

async function fetchJSON(url, options = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT);
  try {
    const res = await fetch(url, { ...options, signal: ctrl.signal });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* keep raw */ }
    if (!res.ok) {
      const detail = json?.error?.message || json?.message || text.slice(0, 200);
      throw new Error(`HTTP ${res.status}: ${detail}`);
    }
    return json ?? { raw: text };
  } finally {
    clearTimeout(timer);
  }
}

function stripCodeFence(s) {
  return String(s || '').replace(/^```[a-z]*\s*/i, '').replace(/```\s*$/, '').trim();
}

/** 从模型返回里抠出 {lang, translation}，容忍前后夹杂解释文字 */
function parseDetectPayload(raw, fallbackLang) {
  const clean = stripCodeFence(raw);
  const tryParse = (s) => { try { return JSON.parse(s); } catch { return null; } };
  let obj = tryParse(clean);
  if (!obj) {
    const start = clean.indexOf('{');
    const end = clean.lastIndexOf('}');
    if (start >= 0 && end > start) obj = tryParse(clean.slice(start, end + 1));
  }
  if (obj && typeof obj === 'object') {
    const lang = String(obj.lang || obj.language || obj.source_lang || '').toLowerCase().slice(0, 5);
    const text = obj.translation ?? obj.text ?? obj.translated ?? '';
    if (String(text).trim()) {
      return { lang: LATIN_LANGS.includes(lang) || lang ? lang : fallbackLang, text: String(text).trim(), structured: true };
    }
  }
  // 模型没按 JSON 走：整段当译文用，语种退回本地脚本判定
  return { lang: fallbackLang, text: clean, structured: false };
}

export function providerState(settings) {
  const t = settings?.translate || {};
  const provider = t.provider || 'mock';
  const llmActive = activeProvider(settings);
  const llmReady = hasLlm(settings);
  const configured =
    (provider === 'llm' && llmReady) ||
    (provider === 'deepl' && !!t.deepl?.apiKey);
  const label =
    provider === 'mock' ? '模拟（未配置 Key）'
      : provider === 'llm' ? 'LLM · ' + (llmActive?.label || '未选择') + (llmReady ? '' : '（未配 Key）')
        : provider.toUpperCase();
  return { provider, configured, label, model: provider === 'llm' ? (llmActive?.model || '') : '' };
}

/**
 * 识别语言 + 翻译，一次搞定。
 * @returns {{ok:boolean, text?:string, detected?:string, detectedLabel?:string, provider:string,
 *            mocked?:boolean, skipped?:boolean, reason?:string, model?:string, latencyMs?:number}}
 */
export async function translateAuto({ text, target = 'zh', settings }) {
  const clean = String(text || '').trim();
  if (!clean) return { ok: false, provider: 'none', reason: '空内容' };

  const local = detectByScript(clean);
  // 原文已经是目标语言，没必要再翻一遍
  if (alreadyIn(clean, target)) {
    return {
      ok: true, text: clean, detected: local || target, detectedLabel: langLabel(local || target),
      provider: 'none', skipped: true, reason: '原文已是目标语言，无需翻译',
    };
  }

  const t = settings?.translate || {};
  const st = providerState(settings);

  if (!st.configured) {
    return {
      ok: true,
      mocked: true,
      provider: 'mock',
      detected: local || 'unknown',
      detectedLabel: langLabel(local) || '未知',
      text: `[MOCK] ${clean}`,
      reason: '翻译服务未配置：请在「设置 → 翻译与 AI 模型」填入 API Key。当前输出仅为链路占位。',
    };
  }

  try {
    if (st.provider === 'llm') {
      const targetName = LANG_NAMES[target] || target;
      const r = await chat({
        settings,
        temperature: 0.1,
        maxTokens: 1600,
        feature: 'message.translate',
        messages: [
          {
            role: 'system',
            content:
              'You are a translation engine for an international-trade salesperson. ' +
              'You do two things in one pass: identify the source language, then translate. ' +
              'Translate faithfully and naturally, keeping the register of a business chat. ' +
              'ALWAYS translate into the exact target language given, whatever it is ' +
              '(Spanish, Portuguese, German, Arabic, Japanese...). Never quietly fall back to English. ' +
              'If the target language is the same as the source, return the text unchanged. ' +
              'Never translate product model codes, Incoterms (FOB/CIF/EXW/DDP/CFR/FCA), currencies, numbers or units. ' +
              'Keep emoji and line breaks. ' +
              'Return ONLY compact JSON, no markdown, no commentary: ' +
              '{"lang":"<ISO 639-1 of the SOURCE text>","translation":"<translation>"}',
          },
          {
            role: 'user',
            content: `Target language: ${targetName}\nSource text:\n"""\n${clean}\n"""`,
          },
        ],
      });
      if (!r.ok) throw new Error(r.reason || 'LLM 调用失败');
      const p = parseDetectPayload(r.text, local || 'unknown');
      const detected = p.lang || local || 'unknown';
      return {
        ok: true,
        text: p.text,
        detected,
        detectedLabel: langLabel(detected) || detected,
        provider: 'llm:' + r.label,
        model: r.model,
        latencyMs: r.latencyMs,
        structured: p.structured,
        failover: r.attempts.filter((a) => !a.ok).map((a) => a.label),
      };
    }

    if (st.provider === 'deepl') {
      const { apiKey, endpoint = 'https://api-free.deepl.com/v2/translate' } = t.deepl;
      const body = new URLSearchParams();
      body.set('text', clean);
      // DeepL 支持的 target_lang 大写码；表里没有的语种退回 EN（DeepL 还会再转一次，聊胜于无）
      const map = {
        zh: 'ZH', en: 'EN', es: 'ES', fr: 'FR', de: 'DE', ar: 'AR', pt: 'PT', ru: 'RU',
        ja: 'JA', ko: 'KO', it: 'IT', nl: 'NL', pl: 'PL', vi: 'VI', id: 'ID', th: 'TH',
        tr: 'TR', uk: 'UK', cs: 'CS', ro: 'RO', hu: 'HU', sv: 'SV', da: 'DA', el: 'EL', ms: 'MS',
      };
      body.set('target_lang', map[target] || 'EN');
      // 原文是中文时明确告诉 DeepL，避免短句判错方向
      if (detectByScript(clean) === 'zh' && map[target] !== 'ZH') body.set('source_lang', 'ZH');
      const started = Date.now();
      const audit = { kind: 'translation', feature: 'message.translate', providerId: 'deepl', vendor: 'deepl', providerLabel: 'DeepL', model: 'deepl' };
      try {
        const json = await fetchJSON(endpoint, {
          method: 'POST',
          headers: {
            Authorization: `DeepL-Auth-Key ${apiKey}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: body.toString(),
        });
        const hit = json?.translations?.[0];
        const out = hit?.text;
        if (!out) throw new Error('DeepL 返回空内容');
        const detected = String(hit?.detected_source_language || local || '').toLowerCase().slice(0, 5) || 'unknown';
        recordAiUsage({ ...audit, httpStatus: 200, durationMs: Date.now() - started });
        return { ok: true, text: out, detected, detectedLabel: langLabel(detected) || detected, provider: 'deepl' };
      } catch (err) {
        recordAiUsage({ ...audit, ok: false, httpStatus: /^HTTP (\d+)/.exec(err.message)?.[1] || null,
          durationMs: Date.now() - started, error: err.message, errorCode: err.name === 'AbortError' ? 'timeout' : 'request-failed' });
        throw err;
      }
    }

    return { ok: false, provider: st.provider, reason: '未知的翻译 provider' };
  } catch (err) {
    return { ok: false, provider: st.provider, reason: err.message };
  }
}

/** 兼容旧调用名 */
export async function translateText({ text, target = 'zh', settings, source }) {
  return translateAuto({ text, target, settings, source });
}

export { langLabel };
