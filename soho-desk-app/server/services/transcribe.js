/**
 * 语音转文字（Speech-to-Text）
 *
 * 支持两种接口：
 * 1. OpenAI 兼容端点：POST {baseUrl}/audio/transcriptions（multipart: file + model）
 *    —— OpenAI Whisper、Groq Whisper、硅基流动、自建 faster-whisper 等。
 * 2. DeepSeek 语音识别：POST {baseUrl}/v1/tools/asr（multipart: file，无需 model）
 *    —— 只能识别 16 位 PCM WAV / Ogg Opus，最长 120 秒、最大 8MiB；可直接复用模型池里的 DeepSeek Key。
 *
 * 配置项放 settings.translate.transcribe = { provider, baseUrl, apiKey, model, auto }：
 *   - provider = 'deepseek' | 'compat'（不填时按 baseUrl 是否含 api.deepseek.com 自动判断）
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
import { resolveFfmpeg, transcodeToOggOpus, probeDurationFile } from './audio.js';

const TIMEOUT = 60000;   // 音频比文本慢，放宽到 60s
const DEEPSEEK_MAX_BYTES = 8 * 1024 * 1024;
const DEEPSEEK_MAX_SEC = 120;

/** 读取转写配置：缺省用 OpenAI Whisper，不写回到 db（不回填，避免和迁移逻辑打架） */
export function transcribeCfg(settings) {
  const t = settings?.translate?.transcribe || {};
  const rawBase = String(t.baseUrl || '').trim().replace(/\/+$/, '');
  const isDeepSeek = t.provider === 'deepseek' || (!t.provider && /api\.deepseek\.com/i.test(rawBase));
  // DeepSeek ASR 可直接复用模型池里的 DeepSeek Key，省得重复填一遍
  const pool = (settings?.llm?.providers || []).find((p) => /deepseek/i.test(`${p?.id || ''} ${p?.baseUrl || ''}`));
  const ownKey = String(t.apiKey || '');
  return {
    provider: isDeepSeek ? 'deepseek' : 'compat',
    baseUrl: rawBase || (isDeepSeek ? 'https://api.deepseek.com/v1' : 'https://api.openai.com/v1'),
    apiKey: ownKey || (isDeepSeek ? String(pool?.apiKey || '') : String(settings?.translate?.llm?.apiKey || '')),
    model: String(t.model || (isDeepSeek ? '' : 'whisper-1')),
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
  const isDs = cfg.provider === 'deepseek';
  if (!cfg.apiKey) {
    const poolHasKey = (settings?.llm?.providers || []).some((p) => p?.apiKey);
    let reason;
    if (isDs) {
      reason = '语音转文字未启用：DeepSeek 语音识别需要 API Key。请在「设置 → 翻译与 AI 模型 → 语音转文字」填写，或在模型池里给 DeepSeek 配好 Key（会自动复用）';
    } else if (poolHasKey) {
      reason = '语音转文字未配置：OpenAI 兼容的转写接口不能用模型池里的对话模型 Key。请到「设置 → 翻译与 AI 模型 → 语音转文字」填写支持 /audio/transcriptions 的服务（OpenAI Whisper、Groq、硅基流动等）的 Base URL、模型和 API Key；若想复用现有 DeepSeek Key，把转写服务类型切到「DeepSeek 语音识别」即可';
    } else {
      reason = `语音转文字未启用：请先在「设置 → 翻译与 AI 模型 → 语音转文字」填 ${cfg.baseUrl.includes('openai.com') ? 'OpenAI Whisper' : '转写服务'} 的 Base URL、模型和 API Key`;
    }
    return { ok: false, reason, needConfig: true };
  }

  const media = findMedia(m.mediaId);
  if (!media) return { ok: false, reason: '语音文件索引丢失' };
  const abs = mediaAbsPath(media);
  if (!abs || !fs.existsSync(abs)) return { ok: false, reason: '语音文件不在磁盘上' };

  const ext = path.extname(media.name) || '.ogg';
  let fileBuf = fs.readFileSync(abs);
  let fileName = media.name || `audio${ext}`;
  let fileMime = media.mime || guessMime(ext);

  if (isDs) {
    // DeepSeek ASR 只接受 16 位 PCM WAV 或 Ogg Opus，时长 ≤120s、大小 ≤8MiB：
    // 统一转成 Ogg/Opus（有 ffmpeg 时），并提前校验时长/大小，避免调用后才失败。
    const oggLike = /\.(ogg|oga|opus)$/i.test(fileName) || /^audio\/(ogg|opus)/i.test(fileMime);
    const wavLike = /\.wav$/i.test(fileName) || /^audio\/(wav|x-wav)/i.test(fileMime);
    const ff = await resolveFfmpeg();
    if (ff) {
      const conv = await transcodeToOggOpus(fileBuf, { voice: false, bitrate: '32k' });
      if (conv.ok) {
        fileBuf = conv.buf;
        fileName = fileName.replace(/\.[^.]+$/, '') + '.ogg';
        fileMime = 'audio/ogg';
      } else if (!oggLike && !wavLike) {
        return { ok: false, reason: `DeepSeek 语音识别只支持 OGG/Opus 或 WAV，转码失败：${conv.error}` };
      }
    } else if (!oggLike && !wavLike) {
      return { ok: false, reason: 'DeepSeek 语音识别只支持 16 位 PCM WAV 或 Ogg Opus，当前音频需要转码但服务端没有可用的 ffmpeg' };
    }
    if (fileBuf.length > DEEPSEEK_MAX_BYTES) {
      return { ok: false, reason: '音频超过 DeepSeek 语音识别 8MB 上限，请裁剪后再试' };
    }
    const dur = await probeDurationFile(abs);
    if (dur != null && dur > DEEPSEEK_MAX_SEC) {
      return { ok: false, reason: `音频时长约 ${Math.round(dur)} 秒，超过 DeepSeek 语音识别 ${DEEPSEEK_MAX_SEC} 秒上限，请裁剪后再试（或换用 OpenAI/Groq/硅基流动）` };
    }
  }

  const fd = new FormData();
  fd.append('file', new File([fileBuf], fileName, { type: fileMime }));
  if (!isDs) fd.append('model', cfg.model);

  // 兼容把完整接口地址直接贴进 Base URL 的情况（如 .../v1/audio/transcriptions、.../v1/tools/asr）
  const stripEnd = (u, suffix) => (u.toLowerCase().endsWith(suffix.toLowerCase())
    ? u.slice(0, -suffix.length).replace(/\/+$/, '') : u);
  const baseTrimmed = stripEnd(stripEnd(cfg.baseUrl, '/audio/transcriptions'), '/tools/asr');
  const dsBase = /\/v\d+$/.test(baseTrimmed) ? baseTrimmed : `${baseTrimmed}/v1`;
  const endpoint = isDs ? `${dsBase}/tools/asr` : `${baseTrimmed}/audio/transcriptions`;
  const timeoutMs = isDs ? 180000 : TIMEOUT;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const started = Date.now();
  const openai = !isDs && cfg.baseUrl.includes('openai.com');
  const shortLabel = isDs ? 'DeepSeek ASR' : openai ? 'Whisper' : '转写服务';
  const baseLog = { feature, provider: isDs ? 'deepseek' : 'transcribe', label: shortLabel, model: isDs ? 'deepseek-asr' : cfg.model };
  const audit = {
    kind: 'speech-to-text', feature,
    providerId: isDs ? 'deepseek-asr' : openai ? 'whisper' : 'custom',
    providerLabel: isDs ? 'DeepSeek 语音识别' : openai ? 'OpenAI Whisper' : '自定义转写服务',
    vendor: isDs ? 'deepseek' : 'stt', model: isDs ? 'deepseek-asr' : cfg.model,
  };
  try {
    const res = await fetch(endpoint, {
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
      const msg = json?.error?.message || json?.message || text.slice(0, 200);
      let reason = `HTTP ${res.status}: ${msg}`;
      if ([401, 403, 404].includes(res.status)) {
        reason += isDs
          ? '（请确认 DeepSeek API Key 正确，且账号已开通语音识别接口）'
          : '（请确认 Base URL 和模型支持 /audio/transcriptions；模型名如 OpenAI: whisper-1、Groq: whisper-large-v3）';
      }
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
      seconds: json?.duration_ms != null ? Math.round(json.duration_ms / 1000)
        : (json?.duration != null ? Math.round(json.duration) : m.transcript?.seconds || 0),
      provider: isDs ? 'deepseek-asr' : openai ? 'whisper' : 'custom',
      ts: new Date().toISOString(),
    };
    logLlmCall({ ...baseLog, ok: true, status: res.status, latencyMs: durationMs });
    recordAiUsage({
      ...audit, httpStatus: res.status, durationMs, usage: json?.usage,
      audioDurationSec: json?.duration_ms != null ? json.duration_ms / 1000 : json?.duration,
    });
    m.transcript = transcript;
    return { ok: true, ...transcript };
  } catch (err) {
    const timeoutText = `转写超时（${Math.round(timeoutMs / 1000)}s）`;
    const reason = err.name === 'AbortError' ? timeoutText : '网络错误：' + err.message;
    logLlmCall({ ...baseLog, ok: false, status: 0, latencyMs: Date.now() - started,
      error: err.name === 'AbortError' ? timeoutText : err.message });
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
