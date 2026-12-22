/**
 * 模型调用日志：每次真正发到模型端点的请求，按天追加到 data/logs/llm-<YYYY-MM-DD>.jsonl。
 *
 * 为什么独立成文件而不是写数据库：
 * - 模型调用可能很频繁，写进 documents 每次都会触发整包保存 + 版本快照，把 revisions 冲掉；
 * - 按天 JSONL 每次只追加一行，排查时可以直接 grep，也能按天/按功能汇总（见 scripts/llm-stats.js）。
 * 写日志失败绝不能影响业务调用，所以整段用 try/catch 吞掉异常。
 */
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from '../config.js';
import { today } from '../lib/time.js';

const LOG_DIR = path.join(DATA_DIR, 'logs');

/**
 * 记录一次模型调用。
 * @param {object} entry
 * @param {string} entry.feature   功能标识，如 translate:inbound / ai:draft:inquiry / doc:pi-labels
 * @param {string} [entry.provider] 供应商 id 或 transcribe
 * @param {string} [entry.label]    供应商显示名
 * @param {string} [entry.model]    实际模型名
 * @param {boolean} entry.ok        是否成功
 * @param {number} [entry.status]   HTTP 状态码
 * @param {number} [entry.latencyMs]
 * @param {object} [entry.usage]    模型返回的 usage 对象
 * @param {string} [entry.error]    失败原因
 * @param {string} [entry.ts]       ISO 时间，缺省当前
 */
export function logLlmCall(entry) {
  try {
    if (!fs.existsSync(LOG_DIR)) fs.mkdirSync(LOG_DIR, { recursive: true });
    const ts = entry.ts || new Date().toISOString();
    const u = entry.usage || {};
    const promptTokens = Number(u.prompt_tokens ?? u.input_tokens ?? 0) || 0;
    const completionTokens = Number(u.completion_tokens ?? u.output_tokens ?? 0) || 0;
    const totalTokens = Number(u.total_tokens ?? (promptTokens + completionTokens)) || 0;
    const row = {
      ts,
      feature: entry.feature || 'unknown',
      provider: entry.provider || '',
      label: entry.label || '',
      model: entry.model || '',
      ok: entry.ok !== false,
      status: Number(entry.status) || 0,
      latencyMs: Number(entry.latencyMs) || 0,
      promptTokens,
      completionTokens,
      totalTokens,
      ...(entry.error ? { error: String(entry.error).slice(0, 300) } : {}),
    };
    const file = path.join(LOG_DIR, `llm-${today(new Date(ts))}.jsonl`);
    fs.appendFileSync(file, JSON.stringify(row) + '\n', 'utf8');
  } catch { /* 日志失败不能影响主流程 */ }
}

/** 日志目录，供统计脚本使用 */
export const LLM_LOG_DIR = LOG_DIR;
