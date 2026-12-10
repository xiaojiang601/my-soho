/**
 * HTML → PDF：写临时文件 → 调 Chrome 的 --print-to-pdf → 读回字节。
 *
 * 两个必须注意的点：
 * 1) 一定要给 --user-data-dir 指向临时目录。否则 Chrome 会把命令行参数转发给
 *    已经开着的那个 Chrome 窗口然后直接退出，我们这边读不到文件。
 * 2) 同时导出多份时不排队会把机器打满，这里限制最多 2 个并发，其余排队。
 */

import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromePath } from './chrome.js';

const MAX_PARALLEL = 2;
const TIMEOUT_MS = 30000;

let running = 0;
const queue = [];

function acquire() {
  if (running < MAX_PARALLEL) {
    running += 1;
    return Promise.resolve();
  }
  return new Promise((resolve) => queue.push(resolve));
}

function release() {
  running -= 1;
  const next = queue.shift();
  if (next) {
    running += 1;
    next();
  }
}

function runChrome(bin, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let err = '';
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error('导出超时（浏览器 30 秒未返回）'));
    }, TIMEOUT_MS);

    child.stderr.on('data', (d) => { err += d.toString(); });
    child.on('error', (e) => {
      clearTimeout(timer);
      reject(new Error(`无法启动浏览器：${e.message}`));
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      // Chrome 打印成功时退出码通常是 0，但 macOS 上偶尔带 1 却已写出文件，
      // 所以不拿退出码判死，交给调用方检查文件内容。
      resolve({ code, err });
    });
  });
}

/** 把一段完整 HTML 渲染成 PDF 字节 */
export async function htmlToPdf(html) {
  const bin = chromePath();
  if (!bin) {
    throw new Error('未找到 Chrome / Chromium，无法导出 PDF。安装 Google Chrome 后重试，或用环境变量 CHROME_PATH 指定浏览器路径。');
  }

  await acquire();
  const dir = await mkdtemp(join(tmpdir(), 'soho-pdf-'));
  const src = join(dir, 'doc.html');
  const out = join(dir, 'doc.pdf');

  try {
    await writeFile(src, html, 'utf8');
    const args = [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--disable-extensions',
      '--disable-background-networking',
      '--hide-scrollbars',
      '--no-pdf-header-footer',
      '--virtual-time-budget=3000',
      `--user-data-dir=${join(dir, 'profile')}`,
      `--print-to-pdf=${out}`,
      pathToFileURL(src).href,
    ];

    const { code, err } = await runChrome(bin, args);

    let buf;
    try {
      buf = await readFile(out);
    } catch {
      const tail = err.split('\n').map((l) => l.trim()).filter(Boolean).slice(-3).join(' / ');
      throw new Error(`PDF 生成失败（浏览器退出码 ${code}）${tail ? '：' + tail : ''}`);
    }
    if (buf.length < 1000 || buf.subarray(0, 5).toString('latin1') !== '%PDF-') {
      throw new Error('PDF 生成失败（输出不是有效的 PDF）');
    }
    return buf;
  } finally {
    release();
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/** 发一份 PDF 下载响应（文件名兼容中文与空格） */
export function sendPdf(res, buf, name) {
  const full = String(name || 'document.pdf').replace(/\.pdf$/i, '') + '.pdf';
  const ascii = full.replace(/[^\x20-\x7E]/g, '').replace(/["\\]/g, '').replace(/[^A-Za-z0-9._-]/g, '-') || 'document.pdf';
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(full)}`);
  res.setHeader('Content-Length', String(buf.length));
  res.setHeader('Cache-Control', 'no-store');
  res.end(buf);
}
