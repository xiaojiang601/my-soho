/**
 * 定位本机 Chrome / Chromium 可执行文件。
 * 导出 PDF 靠浏览器的 headless 渲染，不引第三方 PDF 库 —— 版式所见即所得，
 * 中日韩文字与阿拉伯语连写都由系统字体栈处理。
 */

import { existsSync } from 'node:fs';

const CANDIDATES = [
  process.env.CHROME_PATH,
  process.env.PUPPETEER_EXECUTABLE_PATH,
  // macOS
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary',
  // Linux
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/microsoft-edge',
  // Windows
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
];

let cached;

/** 找到可用的浏览器路径；找不到返回 '' */
export function chromePath() {
  if (cached !== undefined) return cached;
  cached = CANDIDATES.find((p) => p && existsSync(p)) || '';
  return cached;
}
