/**
 * 多 LLM 供应商抽象层
 * - 每个供应商就是一个 OpenAI 兼容的 /chat/completions 端点
 * - 默认「选定即用」：设置里选了哪家就用哪家，失败直接报错，绝不偷偷换成另一家
 * - 只有显式打开 failover 才按顺序降级
 * - 密钥只存在服务端 db.json，对外接口只暴露 hasKey 布尔值
 */

import { logLlmCall } from './llmLog.js';
import { recordAiUsage } from './aiUsage.js';

const TIMEOUT = 25000;

export const PRESETS = {
  deepseek: { label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
  glm: { label: 'GLM（OpenRouter）', baseUrl: 'https://openrouter.ai/api/v1', model: 'z-ai/glm-4.7-flash' },
  zhipu: { label: 'GLM（智谱直连）', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4-flash' },
  openai: { label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  gpt4o: { label: 'OpenAI GPT-4o', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o' },
  gpt41: { label: 'OpenAI GPT-4.1 mini', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4.1-mini' },
  gemini: { label: 'Google Gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.0-flash' },
  mistral: { label: 'Mistral（Muse）', baseUrl: 'https://api.mistral.ai/v1', model: 'mistral-small-latest' },
  moonshot: { label: 'Moonshot', baseUrl: 'https://api.moonshot.cn/v1', model: 'moonshot-v1-8k' },
  custom: { label: '自定义端点', baseUrl: '', model: '' },
};

const DEFAULT_PROVIDERS = [
  { id: 'deepseek', enabled: true, apiKey: '' },
  { id: 'glm', enabled: true, apiKey: '' },
];

function mk(p) {
  const base = PRESETS[p.id] || { label: p.label || p.id, baseUrl: '', model: '' };
  return {
    id: p.id,
    label: p.label || base.label,
    baseUrl: p.baseUrl != null ? p.baseUrl : base.baseUrl,
    model: p.model != null ? p.model : base.model,
    apiKey: p.apiKey || '',
    enabled: p.enabled !== false,
  };
}

/** 保证 settings.llm 结构存在；顺带迁移旧版单一 translate.llm 配置 */
export function ensureLlm(settings) {
  if (!settings) return { active: '', providers: [] };
  if (!settings.llm || typeof settings.llm !== 'object') settings.llm = { active: '', providers: [] };
  const L = settings.llm;
  if (!Array.isArray(L.providers)) L.providers = [];

  const legacy = settings.translate?.llm;
  if (!L.providers.length && legacy?.apiKey && legacy?.baseUrl) {
    L.providers.push(mk({ id: 'legacy', label: '自定义 LLM', baseUrl: legacy.baseUrl, model: legacy.model, apiKey: legacy.apiKey }));
  }
  for (const d of DEFAULT_PROVIDERS) {
    if (!L.providers.some((p) => p.id === d.id)) L.providers.push(mk(d));
  }
  L.providers = L.providers.map(mk);
  // 选定即用：active 指向的供应商即使没配 Key 也保持不变，交给调用方明确报错，
  // 绝不静默换成列表里另一家（这正是"以 GLM 为主"那种隐性替换的根源）。
  if (!L.active || !L.providers.some((p) => p.id === L.active)) {
    const ready = L.providers.filter(isConfigured);
    L.active = (ready[0] || L.providers[0] || {}).id || '';
  }
  if (typeof L.failover !== 'boolean') L.failover = false;
  return L;
}

export function providersOf(settings) {
  return ensureLlm(settings).providers;
}

export function isConfigured(p) {
  return !!(p && p.enabled !== false && p.apiKey && p.baseUrl);
}

/** 用户当前选定的那一家（不看是否配好 Key，选谁就是谁） */
export function chosenProvider(settings, prefer) {
  const L = ensureLlm(settings);
  const id = prefer || L.active;
  return L.providers.find((p) => p.id === id) || null;
}

/** 选定的供应商是否可用于实际调用 */
export function hasLlm(settings) {
  return isConfigured(chosenProvider(settings));
}

/** 已配置的供应商，选定的排第一（仅在开启降级时使用） */
export function orderedProviders(settings, prefer) {
  const L = ensureLlm(settings);
  const ready = L.providers.filter(isConfigured);
  const head = ready.find((p) => p.id === (prefer || L.active));
  if (!head) return ready;
  return [head, ...ready.filter((p) => p.id !== head.id)];
}

export function activeProvider(settings) {
  return chosenProvider(settings);
}

/**
 * 规整 Base URL：用户常把完整接口地址贴进来（如 https://xxx/v1/chat/completions），
 * 这里去掉尾部已包含的 endpoint，避免再拼一次变成 /chat/completions/chat/completions。
 */
export function normalizeBaseUrl(raw, suffix = '') {
  let u = String(raw || '').trim().replace(/\/+$/, '');
  const s = String(suffix || '').replace(/\/+$/, '');
  if (s && u.toLowerCase().endsWith(s.toLowerCase())) {
    u = u.slice(0, -s.length).replace(/\/+$/, '');
  }
  return u;
}

/** 单次调用：每个供应商的网络请求独立记录，失败也不吞掉。 */
async function callOnce(p, { messages, temperature, maxTokens, feature = 'chat' }) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT);
  const started = Date.now();
  const audit = { feature, providerId: p.id, vendor: p.vendor, providerLabel: p.label, model: p.model };
  try {
    const url = normalizeBaseUrl(p.baseUrl, '/chat/completions') + '/chat/completions';
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${p.apiKey}` };
    if (/openrouter\.ai/i.test(url)) headers['X-Title'] = 'SOHO Trade Desk';
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ model: p.model, temperature, max_tokens: maxTokens, messages }),
      signal: ctrl.signal,
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* 保留原文用于报错 */ }
    const latencyMs = Date.now() - started;
    if (!res.ok) {
      const msg = json?.error?.message || json?.message || text.slice(0, 200);
      logLlmCall({
        feature, provider: p.id, label: p.label, model: p.model,
        ok: false, status: res.status, latencyMs, error: msg,
      });
      const err = new Error(`HTTP ${res.status}: ${msg}`);
      err.status = res.status;
      err.latencyMs = latencyMs;
      err.logged = true;
      throw err;
    }
    const out = String(json?.choices?.[0]?.message?.content || '')
      .replace(/^```[a-z]*\s*/i, '').replace(/```\s*$/, '').trim();
    if (!out) throw new Error('模型返回空内容');
    logLlmCall({
      feature, provider: p.id, label: p.label, model: json?.model || p.model,
      ok: true, status: res.status, latencyMs, usage: json?.usage || null,
    });
    const result = {
      ok: true,
      text: out,
      providerId: p.id,
      label: p.label,
      model: json?.model || p.model,
      latencyMs,
      usage: json?.usage || null,
    };
    recordAiUsage({ ...audit, model: result.model, httpStatus: res.status, durationMs: latencyMs, usage: result.usage });
    return result;
  } catch (err) {
    if (!err.logged) {
      logLlmCall({
        feature, provider: p.id, label: p.label, model: p.model,
        ok: false, status: err.status || 0, latencyMs: Date.now() - started,
        error: err.name === 'AbortError' ? '请求超时' : err.message,
      });
    }
    const timeout = err.name === 'AbortError';
    recordAiUsage({ ...audit, ok: false, httpStatus: err.status, durationMs: err.latencyMs || Date.now() - started,
      error: err.message, errorCode: timeout ? 'timeout' : 'request-failed' });
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 调用模型。
 * 默认严格模式：只打用户选定的那一家，失败就把真实原因抛给上层，不换人。
 * 显式打开 failover 时才按顺序降级（attempts 会记录每一家的成败）。
 * @returns {Promise<{ok:boolean, text?:string, providerId?:string, label?:string, model?:string, latencyMs?:number,
 *                    usage?:object|null, attempts:Array<{id:string,label:string,ok:boolean,error?:string,status?:number}>}>}
 */
export async function chat({ settings, messages, temperature = 0.3, maxTokens = 1200, prefer, feature = 'chat' }) {
  const L = ensureLlm(settings);
  const attempts = [];

  // 严格模式（默认）：选定即用
  if (L.failover !== true) {
    const p = chosenProvider(settings, prefer);
    if (!p) {
      return { ok: false, attempts, reason: '还没有选择模型，请到「设置 → 翻译与 AI 模型」选一家' };
    }
    if (!isConfigured(p)) {
      const why = p.enabled === false ? '已被停用' : (!p.apiKey ? '没有填 API Key' : '没有填 Base URL');
      return {
        ok: false,
        attempts: [{ id: p.id, label: p.label, ok: false, error: why, status: 0 }],
        reason: `当前选定的模型「${p.label}」${why}。系统不会自动换成别的模型，请补齐配置或改选其他模型。`,
      };
    }
    try {
      const r = await callOnce(p, { messages, temperature, maxTokens, feature });
      attempts.push({ id: p.id, label: p.label, ok: true, latencyMs: r.latencyMs });
      return { ...r, attempts };
    } catch (err) {
      attempts.push({ id: p.id, label: p.label, ok: false, error: err.message, status: err.status || 0 });
      return {
        ok: false,
        attempts,
        reason: `${p.label} 调用失败：${err.message}（按当前设置不会自动切换到其他模型）`,
      };
    }
  }

  // 显式降级模式
  const list = orderedProviders(settings, prefer);
  if (!list.length) {
    return { ok: false, attempts, reason: '没有已配置 Key 的 LLM 供应商' };
  }
  for (const p of list) {
    try {
      const r = await callOnce(p, { messages, temperature, maxTokens, feature });
      attempts.push({ id: p.id, label: p.label, ok: true, latencyMs: r.latencyMs });
      return { ...r, attempts };
    } catch (err) {
      attempts.push({ id: p.id, label: p.label, ok: false, error: err.message, status: err.status || 0 });
    }
  }
  return { ok: false, attempts, reason: attempts.map((a) => `${a.label}: ${a.error}`).join('；') };
}

/** 单个供应商连通性测试（不走降级，测的就是这一个） */
export async function testProvider({ settings, id }) {
  const L = ensureLlm(settings);
  const p = L.providers.find((x) => x.id === id);
  if (!p) return { ok: false, reason: '未找到该供应商' };
  if (!p.apiKey) return { ok: false, reason: '未填 API Key' };
  if (!p.baseUrl) return { ok: false, reason: '未填 Base URL' };
  try {
    const r = await callOnce(p, {
      messages: [{ role: 'user', content: 'Reply with exactly: OK' }],
      temperature: 0,
      maxTokens: 16,
      feature: 'llm:test',
    });
    return { ok: true, label: p.label, model: r.model, latencyMs: r.latencyMs, text: r.text, usage: r.usage };
  } catch (err) {
    return { ok: false, label: p.label, status: err.status || 0, latencyMs: err.latencyMs || 0, reason: err.message };
  }
}
