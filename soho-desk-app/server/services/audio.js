/**
 * 音频转码工具：把任意常见音频格式转成 WhatsApp 语音条要求的 OGG/Opus 容器。
 *
 * 优先使用 ffmpeg-static（package.json optionalDependencies，随 npm install 下载二进制），
 * 其次环境变量 FFMPEG_PATH，最后回退系统 PATH 里的 ffmpeg。
 * 都没有时不报错中断，由调用方决定降级逻辑（原样发送或提示用户）。
 */
import { spawn, spawnSync } from 'node:child_process';

let cached; // undefined = 未探测；null = 不可用；string = 可执行文件路径

function probe(bin) {
  if (!bin) return false;
  try {
    const r = spawnSync(bin, ['-version'], { timeout: 6000, stdio: 'ignore' });
    return r.status === 0;
  } catch { return false; }
}

/** 找到可用的 ffmpeg 路径（找不到返回 null） */
export async function resolveFfmpeg() {
  if (cached !== undefined) return cached;
  cached = null;
  const candidates = [];
  if (process.env.FFMPEG_PATH) candidates.push(process.env.FFMPEG_PATH);
  try {
    const mod = await import('ffmpeg-static');
    const p = mod?.default || mod;
    if (typeof p === 'string' && p) candidates.push(p);
  } catch { /* 没装 ffmpeg-static，走系统 ffmpeg */ }
  candidates.push('ffmpeg');
  for (const bin of candidates) {
    if (probe(bin)) { cached = bin; break; }
  }
  return cached;
}

/**
 * 把音频缓冲转成 OGG/Opus（libopus 编码）。
 * @param {Buffer} buf 输入音频（mp3/wav/m4a/aac/amr/webm/ogg 等）
 * @param {{ voice?: boolean, bitrate?: string }} opts voice=true 时按语音条优化：单声道、voip 应用模式、24k 码率
 * @returns {Promise<{ ok: boolean, buf?: Buffer, error?: string }>}
 */
export async function transcodeToOggOpus(buf, { voice = false, bitrate } = {}) {
  if (!buf || !buf.length) return { ok: false, error: '音频内容为空' };
  const ffmpeg = await resolveFfmpeg();
  if (!ffmpeg) return { ok: false, error: '服务端未找到 ffmpeg（可设置环境变量 FFMPEG_PATH，或执行 npm install ffmpeg-static）' };

  const args = [
    '-hide_banner', '-loglevel', 'error',
    '-i', 'pipe:0',
    '-vn', '-map_metadata', '-1',
    ...(voice ? ['-ac', '1', '-ar', '48000', '-application', 'voip', '-b:a', bitrate || '24k']
      : ['-ar', '48000', '-application', 'audio', '-b:a', bitrate || '64k']),
    '-c:a', 'libopus',
    '-f', 'ogg',
    'pipe:1',
  ];

  return new Promise((resolve) => {
    let settled = false;
    const done = (r) => { if (!settled) { settled = true; resolve(r); } };
    let p;
    try {
      p = spawn(ffmpeg, args);
    } catch (err) {
      return done({ ok: false, error: err.message });
    }
    const chunks = [];
    let errText = '';
    const timer = setTimeout(() => {
      try { p.kill('SIGKILL'); } catch { /* ignore */ }
      done({ ok: false, error: '音频转码超时' });
    }, 60000);
    p.stdout.on('data', (d) => chunks.push(d));
    p.stderr.on('data', (d) => { errText += d.toString(); });
    p.on('error', (err) => { clearTimeout(timer); done({ ok: false, error: '启动 ffmpeg 失败：' + err.message }); });
    p.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0 && chunks.length) {
        done({ ok: true, buf: Buffer.concat(chunks) });
      } else {
        done({ ok: false, error: (errText || `ffmpeg 退出码 ${code}`).trim().slice(0, 300) });
      }
    });
    p.stdin.on('error', () => { /* 进程提前退出时忽略 EPIPE */ });
    p.stdin.end(buf);
  });
}

/**
 * 探测磁盘音频文件时长（秒），用于校验第三方接口的时长上限（如 DeepSeek ASR 最长 120 秒）。
 * 注意：必须传文件路径；从 stdin 管道读流时 ffmpeg 拿不到时长（Duration: N/A）。
 * 依赖 ffmpeg；不可用或解析失败时返回 null，由调用方自行决定是否放行。
 */
export async function probeDurationFile(filePath) {
  if (!filePath) return null;
  const ffmpeg = await resolveFfmpeg();
  if (!ffmpeg) return null;
  return new Promise((resolve) => {
    let resolved = false;
    const done = (v) => { if (!resolved) { resolved = true; resolve(v); } };
    let p;
    try {
      p = spawn(ffmpeg, ['-hide_banner', '-i', filePath]);
    } catch { return done(null); }
    let err = '';
    p.stderr.on('data', (d) => { err += d.toString(); });
    p.stdout.on('data', () => { /* 丢弃转码输出，避免缓冲撑满 */ });
    p.on('error', () => done(null));
    const timer = setTimeout(() => { try { p.kill('SIGKILL'); } catch { /* ignore */ } done(null); }, 15000);
    p.on('close', () => {
      clearTimeout(timer);
      const m = err.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
      done(m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : null);
    });
  });
}

/** 文件名/ MIME 是否已经是 OGG/Opus 容器（无需再转码的最低判断） */
export function looksLikeOggAudio(name = '', mime = '') {
  const ext = String(name.match(/\.[a-z0-9]+$/i)?.[0] || '').toLowerCase();
  if (['.ogg', '.oga', '.opus'].includes(ext)) return true;
  return /^audio\/(ogg|opus)\b/i.test(String(mime || ''));
}
