/**
 * 语音转文字（Speech-to-Text）
 *
 * 与 LLM 层同一套「OpenAI 兼容端点」思路：任何实现了
 *   POST {baseUrl}/audio/transcriptions  （multipart/form-data: file + model）
 * 的服务都能接——OpenAI Whisper、Groq Whisper（快且便宜）、硅基流动、自建 faster-whisper 等。
 *
 * 配置项放 settings.translate.transcribe = { baseUrl, apiKey, model, auto }：
 *   - 默认 baseUrl/https://api.openai.com/v1，model/whisper-1
 *   - auto=true 时，语音一入库就异步转写；默认 false，手动转写不受影响
 *
 * 从消息读取音频：消息已把媒体落盘到 data/media/<yyyy-mm>/<id>-<name>，这里直接读文件，
 * 不再重新走网络（webhook 阶段已经下载过一次，重复下载是浪费）。
 */

import fs from 'node:fs';
import path from 'node:path';
import { db } from '../db/index.js';
import { findMedia, mediaAbsPath } from './media.js';
import { findMsg } from './conversation.js';
import { logLlmCall } from './llmLog.js';
import { recordAiUsage } from './aiUsage.js';

const TIMEOUT = 60000;   // 音频比文本慢，放宽到 60s

/** 读取转写配置：缺省用 OpenAI Whisper，不写回到 db（不回填，避免和迁移逻辑打架） */
export function transcribeCfg(settings) {
  const t = settings?.translate?.transcribe || {};
  return {
    baseUrl: String(t.baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, ''),
    apiKey: String(t.apiKey || settings?.translate?.llm?.apiKey || ''),
    model: String(t.model || 'whisper-1'),
    auto: t.auto === true,          // 默认关：只有显式开启才自动转写，避免无意消耗 API 额度
  };
}

export function transcribeReady(settings) {
  const c = transcribeCfg(settings);
  return !!(c.baseUrl && c.apiKey);
}

/**
 * 转写一条语音消息。
 * @param {string} msgId 目标消息 id（必须 kind==='audio' 且已带 mediaId）
 * @param {object} settings db().settings
 * @returns {Promise<{ok:boolean, text?:string, lang?:string, seconds?:number, reason?:string}>}
 */
export async function transcribeMessage(msgId, settings, feature = 'transcribe') {
  const m = findMsg(msgId);
  if (!m) return { ok: false, reason: '消息不存在' };
  if (m.kind !== 'audio') return { ok: false, reason: '这条消息不是语音' };
  if (!m.mediaId) return { ok: false, reason: '语音文件还没下载下来（webhook 里的媒体 id 还没换成文件）' };
  if (m.transcript?.text) return { ok: true, text: m.transcript.text, lang: m.transcript.lang, seconds: m.transcript.seconds, cached: true };

  const cfg = transcribeCfg(settings);
  if (!cfg.apiKey) {
    return {
      ok: false,
      reason: `语音转文字未启用：请先在「设置」里填 ${cfg.baseUrl.includes('openai.com') ? 'OpenAI' : '转写服务'} 的 API Key`,
      needConfig: true,
    };
  }

  const media = findMedia(m.mediaId);
  if (!media) return { ok: false, reason: '语音文件索引丢失' };
  const abs = mediaAbsPath(media);
  if (!abs || !fs.existsSync(abs)) return { ok: false, reason: '语音文件不在磁盘上' };

  const ext = path.extname(media.name) || '.ogg';
  const file = new File([fs.readFileSync(abs)], media.name, { type: media.mime || guessMime(ext) });

  const fd = new FormData();
  fd.append('file', file);
  fd.append('model', cfg.model);

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT);
  const started = Date.now();
  const openai = cfg.baseUrl.includes('openai.com');
  const baseLog = { feature, provider: 'transcribe', label: openai ? 'Whisper' : '转写服务', model: cfg.model };
  const audit = {
    kind: 'speech-to-text', feature,
    providerId: openai ? 'whisper' : 'custom', providerLabel: openai ? 'OpenAI Whisper' : '自定义转写服务',
    vendor: 'stt', model: cfg.model,
  };
  try {
    const res = await fetch(`${cfg.baseUrl}/audio/transcriptions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${cfg.apiKey}` },
      body: fd,
      signal: ctrl.signal,
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* 兼容纯文本返回 */ }
    const durationMs = Date.now() - started;
    if (!res.ok) {
      const msg = json?.error?.message || text.slice(0, 200);
      const reason = `HTTP ${res.status}: ${msg}`;
      logLlmCall({ ...baseLog, ok: false, status: res.status, latencyMs: durationMs, error: msg });
      recordAiUsage({ ...audit, ok: false, httpStatus: res.status, durationMs, error: reason, errorCode: 'request-failed' });
      return { ok: false, reason };
    }
    const out = String(json?.text || text || '').trim();
    if (!out) {
      logLlmCall({ ...baseLog, ok: false, status: res.status, latencyMs: durationMs, error: '转写结果为空' });
      recordAiUsage({ ...audit, ok: false, httpStatus: res.status, durationMs, usage: json?.usage,
        error: '转写结果为空（可能是背景噪音，或者文件损坏）', errorCode: 'empty-result' });
      return { ok: false, reason: '转写结果为空（可能是背景噪音，或者文件损坏）' };
    }

    const transcript = {
      text: out,
      lang: json?.language || '',
      seconds: json?.duration != null ? Math.round(json.duration) : m.transcript?.seconds || 0,
      provider: openai ? 'whisper' : 'custom',
      ts: new Date().toISOString(),
    };
    logLlmCall({ ...baseLog, ok: true, status: res.status, latencyMs: durationMs });
    recordAiUsage({ ...audit, httpStatus: res.status, durationMs, usage: json?.usage, audioDurationSec: json?.duration });
    m.transcript = transcript;
    return { ok: true, ...transcript };
  } catch (err) {
    const reason = err.name === 'AbortError' ? '转写超时（60s）' : '网络错误：' + err.message;
    logLlmCall({ ...baseLog, ok: false, status: 0, latencyMs: Date.now() - started,
      error: err.name === 'AbortError' ? '转写超时（60s）' : err.message });
    recordAiUsage({ ...audit, ok: false, durationMs: Date.now() - started, error: reason,
      errorCode: err.name === 'AbortError' ? 'timeout' : 'request-failed' });
    return { ok: false, reason };
  } finally {
    clearTimeout(timer);
  }
}

function guessMime(ext) {
  return {
    '.ogg': 'audio/ogg', '.oga': 'audio/ogg', '.opus': 'audio/opus',
    '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.aac': 'audio/aac',
    '.amr': 'audio/amr', '.wav': 'audio/wav',
  }[ext.toLowerCase()] || 'application/octet-stream';
}
