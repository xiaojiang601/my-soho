/**
 * 品牌资源：公司 logo 的读、换、还原。
 *
 * 分两组注册：
 * - 读（GET）必须公开 —— 登录页、登录前的图标都要用到它，且图片本身不是敏感信息；
 * - 写（PUT / DELETE）走正常鉴权，放在 requireApiAuth 之后。
 *
 * 上传只收白名单里的图片类型，落盘到 data/brand/logo.<ext>，
 * 换图时先清掉其它扩展名的旧文件，避免「上传 png 后旧的 jpg 还在」。
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from '../config.js';
import { ok, fail, wrap } from '../lib/http.js';
import { logoPath, markPath, isCustomLogo, logoVersion, UPLOAD_TYPES } from '../services/logo.js';

const UPLOAD_DIR = path.join(DATA_DIR, 'brand');
const MAX_BYTES = 2 * 1024 * 1024;

/** 按扩展名给 Content-Type，不信任客户端声明 */
const MIME = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml',
};

function sendImage(res, file) {
  const buf = readFileSync(file);
  const ext = path.extname(file).toLowerCase();
  const mtime = Math.round(statSync(file).mtimeMs);
  res.setHeader('Content-Type', MIME[ext] || 'image/png');
  res.setHeader('Content-Length', String(buf.length));
  // 必须每次回源校验：换 logo 后老图不能继续被浏览器用着
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('ETag', `"${mtime}-${buf.length}"`);
  res.setHeader('Last-Modified', new Date(mtime).toUTCString());
  res.end(buf);
}

/** 公开：横版 logo 与方形标记 */
export function registerBrandPublicRoutes(app) {
  app.get('/api/brand/logo', (req, res) => {
    const file = logoPath();
    if (!existsSync(file)) return res.status(404).type('text/plain').send('logo not found');
    return sendImage(res, file);
  });

  app.get('/api/brand/logo-mark', (req, res) => {
    const file = markPath();
    if (!existsSync(file)) return res.status(404).type('text/plain').send('logo mark not found');
    return sendImage(res, file);
  });
}

/** 需要登录：上传替换 / 还原内置 */
export function registerBrandRoutes(app) {
  app.put('/api/brand/logo', wrap((req, res) => {
    const dataUrl = String(req.body?.dataUrl || '');
    const m = /^data:([a-z/+.-]+);base64,([A-Za-z0-9+/=\s]+)$/i.exec(dataUrl);
    if (!m) return fail(res, 400, '请上传图片文件（data URL 格式不正确）');

    const mime = m[1].toLowerCase();
    const ext = UPLOAD_TYPES[mime];
    if (!ext) return fail(res, 400, `不支持的类型 ${mime}，请用 PNG / JPG / WebP / SVG`);

    const buf = Buffer.from(m[2].replace(/\s/g, ''), 'base64');
    if (!buf.length) return fail(res, 400, '图片内容为空');
    if (buf.length > MAX_BYTES) return fail(res, 400, `图片太大（${Math.round(buf.length / 1024)}KB），请压到 2MB 以内`);

    mkdirSync(UPLOAD_DIR, { recursive: true });
    // 同名不同扩展名的旧文件先删，logoPath() 才不会读到上一版
    for (const f of readdirSync(UPLOAD_DIR)) {
      if (/^logo\.(png|jpe?g|webp|svg)$/i.test(f)) unlinkSync(path.join(UPLOAD_DIR, f));
    }
    writeFileSync(path.join(UPLOAD_DIR, `logo${ext}`), buf);

    return ok(res, { logoVersion: logoVersion(), logoCustom: isCustomLogo(), bytes: buf.length });
  }));

  app.delete('/api/brand/logo', wrap((req, res) => {
    if (!existsSync(UPLOAD_DIR)) return ok(res, { logoVersion: logoVersion(), logoCustom: false });
    for (const f of readdirSync(UPLOAD_DIR)) {
      if (/^logo\.(png|jpe?g|webp|svg)$/i.test(f)) unlinkSync(path.join(UPLOAD_DIR, f));
    }
    return ok(res, { logoVersion: logoVersion(), logoCustom: isCustomLogo() });
  }));
}
