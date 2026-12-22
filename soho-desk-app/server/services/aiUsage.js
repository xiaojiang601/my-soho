/**
 * AI 用量审计：每次真实的供应商网络请求都追加一条 JSONL。
 * 不记录 API Key、提示词、消息正文或客户资料；token 只采用供应商返回值。
 */
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { DATA_DIR } from '../config.js';

const LOG_FILE = path.resolve(process.env.AI_USAGE_LOG || path.join(DATA_DIR, 'ai-usage.jsonl'));
const MAX_LOG_BYTES = 10 * 1024 * 1024;

function nonNegativeNumber(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function nonNegativeInt(v) {
  const n = nonNegativeNumber(v);
  return n === null ? null : Math.round(n);
}

/** 兼容 OpenAI 及新版接口的 usage 字段；不返回 token 的接口保持 null，不估算。 */
export function tokenUsageOf(usage) {
  if (!usage || typeof usage !== 'object') return null;
  const input = nonNegativeInt(usage.prompt_tokens ?? usage.input_tokens);
  const output = nonNegativeInt(usage.completion_tokens ?? usage.output_tokens);
  let total = nonNegativeInt(usage.total_tokens ?? usage.totalTokens);
  if (total === null && input !== null && output !== null) total = input + output;
  if (input === null && output === null && total === null) return null;
  return { input, output, total };
}

export function recordAiUsage({
  kind = 'llm', feature = 'unspecified', providerId = '', vendor = '', providerLabel = '',
  model = '', ok = true, httpStatus = null, durationMs = null, usage = null,
  error = '', errorCode = '', audioDurationSec = null,
}) {
  const row = {
    id: randomUUID(),
    ts: new Date().toISOString(),
    kind: String(kind).slice(0, 40),
    feature: String(feature).slice(0, 80),
    providerId: String(providerId || '').slice(0, 80),
    vendor: String(vendor || '').slice(0, 40),
    providerLabel: String(providerLabel || '').slice(0, 80),
    model: String(model || '').slice(0, 120),
    ok: !!ok,
    httpStatus: nonNegativeInt(httpStatus),
    durationMs: nonNegativeInt(durationMs),
    tokens: tokenUsageOf(usage),
    audioDurationSec: nonNegativeNumber(audioDurationSec),
  };
  if (!ok) {
    row.error = String(error || 'AI 请求失败').slice(0, 400);
    row.errorCode = String(errorCode || '').slice(0, 60);
  }
  try {
    fs.mkdirSync(path.dirname(LOG_FILE), { recursive: true });
    // 单个日志超过 10MB 时保留一个旧的轮转文件，避免长期使用占满磁盘。
    if (fs.existsSync(LOG_FILE) && fs.statSync(LOG_FILE).size >= MAX_LOG_BYTES) {
      fs.renameSync(LOG_FILE, `${LOG_FILE}.1`);
    }
    fs.appendFileSync(LOG_FILE, `${JSON.stringify(row)}\n`, 'utf8');
  } catch (err) {
    // 审计失败不能影响翻译、报价或消息收发。
    console.warn('[ai-usage] 写入用量日志失败:', err.message);
  }
  return row;
}
