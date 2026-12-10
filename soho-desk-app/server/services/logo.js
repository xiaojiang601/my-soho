/**
 * 公司 logo：前端展示与 PDF 内联共用的唯一来源。
 *
 * 解析顺序：data/brand/logo.*（用户在 设置 → 公司信息 上传的） > server/assets/brand/logo.png（内置）。
 * 两个必须注意的点：
 * 1) PDF 里一定要内联成 data URI。Chrome 渲染的是临时目录里的单文件 HTML，
 *    既不能带 Authorization 头也不能可靠地读相对路径，内联是唯一稳的做法。
 * 2) 不缓存「文件内容」而缓存「路径 + mtime」，用户换过 logo 后下一次导出立即生效，
 *    不用重启服务。
 */

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { DATA_DIR, SERVER_DIR } from '../config.js';

const BUILTIN_DIR = path.join(SERVER_DIR, 'assets', 'brand');
const UPLOAD_DIR = path.join(DATA_DIR, 'brand');

const MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
};

/** 允许上传的类型（白名单，不猜扩展名） */
export const UPLOAD_TYPES = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'image/svg+xml': '.svg',
};

/** PNG 尺寸直接读 IHDR，省得引图片库；其它格式返回 0，交给 CSS 控制高度 */
function pngSize(buf) {
  if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

/** data/brand 下用户上传的 logo（同名不同扩展名只认第一个） */
function uploadedPath() {
  if (!existsSync(UPLOAD_DIR)) return '';
  const hit = readdirSync(UPLOAD_DIR)
    .filter((f) => /^logo\.(png|jpe?g|webp|svg)$/i.test(f))
    .sort()[0];
  return hit ? path.join(UPLOAD_DIR, hit) : '';
}

/** 当前生效的 logo 文件路径（后端读文件用） */
export function logoPath() {
  return uploadedPath() || path.join(BUILTIN_DIR, 'logo.png');
}

/** 方形标记：只用于侧栏收起态与浏览器图标，跟随内置资源 */
export function markPath() {
  return path.join(BUILTIN_DIR, 'logo-mark.png');
}

/** 版本号 = mtime，前端拿它做 ?v= 破缓存 */
export function logoVersion(file = logoPath()) {
  try {
    return String(Math.round(statSync(file).mtimeMs));
  } catch {
    return '0';
  }
}

/** 是否用的是用户上传的那份 */
export function isCustomLogo() {
  return !!uploadedPath();
}

/**
 * 读取 logo 并转成 data URI。
 * @returns {{ dataUri:string, width:number, height:number, path:string }}
 */
export function logoData() {
  const file = logoPath();
  const buf = readFileSync(file);
  const ext = path.extname(file).toLowerCase();
  const size = pngSize(buf) || { width: 0, height: 0 };
  return {
    dataUri: `data:${MIME[ext] || 'image/png'};base64,${buf.toString('base64')}`,
    width: size.width,
    height: size.height,
    path: file,
  };
}

/** 给 PDF 的 <img>：拿不到 logo 时返回空串，由调用方决定要不要留位 */
export function logoImgTag(cls = 'doc-logo') {
  try {
    const { dataUri, width, height } = logoData();
    const dim = width && height ? ` width="${width}" height="${height}"` : '';
    return `<img class="${cls}" src="${dataUri}"${dim} alt="">`;
  } catch {
    return '';
  }
}
