/**
 * 消息媒体落地：入站下载 / 出站上传，统一存到 data/media/<yyyy-mm>/<id>-<name>。
 *
 * 为什么不用附件中心（data/uploads）：附件中心是「单证/图纸」的业务资产，会挂到 PI、
 * 客户、节点上，也会显示在附件列表里。聊天里发的一张随手图不该污染那个列表，
 * 所以媒体单独一棵目录、单独一张索引表 db.media。
 *
 * 对外访问：/api/media/:id/raw 需要登录态，Meta 抓不到。
 * 所以另有 /media-public/:id/:token —— token = HMAC(mediaId) 前 16 位，无需登录、
 * 不可枚举，Messenger 发媒体时用这个地址。
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { db, uid, touch } from '../db/index.js';
import { DATA_DIR, MEDIA_DIR } from '../config.js';
import { EXT_MIME, kindOfExt, extOfMime, maxBytesOf, KINDS } from './msgTypes.js';

const PUBLIC_SECRET = process.env.MEDIA_SECRET || 'soho-media-public';

/** 文件名净化：只留字母数字与中英文，杜绝 ../ 穿越 */
export function safeName(name) {
  const base = path.basename(String(name || 'file'));
  const cleaned = base.replace(/[^\w\u4e00-\u9fa5.\-]/g, '_').slice(-80);
  return cleaned || 'file';
}

/** 公开访问令牌：不可枚举、可复算（重启后老链接仍有效） */
export function publicToken(mediaId) {
  return crypto.createHmac('sha256', PUBLIC_SECRET).update(String(mediaId)).digest('hex').slice(0, 16);
}

export function publicPath(m) {
  return `/media-public/${m.id}/${publicToken(m.id)}`;
}

/** 落盘并登记索引，返回 media 记录 */
export function saveMedia({ buf, name, mime, kind, convId = '', msgId = '', origin = 'out', extra = {} }) {
  if (!buf || !buf.length) throw new Error('文件内容为空');
  const k = kind || kindOfExt(path.extname(String(name || '')).toLowerCase());
  const limit = maxBytesOf(k);
  if (buf.length > limit) {
    const label = KINDS[k]?.label || '文件';
    throw new Error(`${label}超过 ${Math.round(limit / 1024 / 1024)}MB，请压缩后再发`);
  }

  const id = uid('md');
  const month = new Date().toISOString().slice(0, 7);
  const dir = path.join(MEDIA_DIR, month);
  fs.mkdirSync(dir, { recursive: true });

  // 入站媒体（视频/图片/语音）Webhook 不带 filename，用 MIME 补上扩展名，
  // 否则落盘文件没后缀，浏览器下载和本地排查都不方便
  let fileName = String(name || '');
  const resolvedMime = String(mime || EXT_MIME[path.extname(fileName).toLowerCase()] || '');
  if (fileName && !path.extname(fileName)) {
    const ext = extOfMime(resolvedMime);
    if (ext) fileName += ext;
  }
  if (!fileName) fileName = `${k}-${id}${extOfMime(resolvedMime)}`;

  const clean = safeName(fileName);
  const abs = path.join(dir, `${id}-${clean}`);
  fs.writeFileSync(abs, buf);

  const m = {
    id,
    name: clean,
    stored: path.relative(DATA_DIR, abs),
    size: buf.length,
    mime: resolvedMime || EXT_MIME[path.extname(clean).toLowerCase()] || 'application/octet-stream',
    kind: k,
    convId,
    msgId,
    origin,          // in=客户发来的 / out=自己发的
    ...extra,
    createdAt: new Date().toISOString(),
  };
  db().media ||= [];
  db().media.push(m);
  return m;
}

export function findMedia(id) {
  return (db().media || []).find((m) => m.id === id) || null;
}

export function mediaAbsPath(m) {
  const abs = path.join(DATA_DIR, m.stored);
  // 再校验一次没跑出 media 目录
  const root = path.resolve(MEDIA_DIR);
  if (!path.resolve(abs).startsWith(root)) return null;
  return abs;
}

/**
 * 从 Meta 下载媒体。
 * 两步：① GET /{version}/{mediaId} 拿临时 download_url（需 Bearer）
 *      ② GET 该 url 拿二进制（CDN，不能带 Authorization，带了会 400）
 */
export async function downloadMetaMedia({ mediaId, cfg }) {
  if (!mediaId) return { ok: false, error: '缺少媒体 id' };
  if (!cfg?.accessToken) return { ok: false, error: '缺少 accessToken，无法下载媒体' };
  const version = cfg.apiVersion || 'v21.0';
  try {
    const metaRes = await fetch(`https://graph.facebook.com/${version}/${mediaId}`, {
      headers: { Authorization: `Bearer ${cfg.accessToken}` },
    });
    const meta = await metaRes.json().catch(() => ({}));
    if (!metaRes.ok) {
      return { ok: false, error: meta?.error?.message || `获取媒体信息失败 HTTP ${metaRes.status}` };
    }
    const url = meta.url;
    if (!url) return { ok: false, error: '媒体信息里没有 download url' };

    const binRes = await fetch(url, { headers: { Authorization: `Bearer ${cfg.accessToken}` } });
    if (!binRes.ok) {
      // CDN 偶发拒绝带 Authorization，退一步不带
      const retry = await fetch(url);
      if (!retry.ok) return { ok: false, error: `下载媒体失败 HTTP ${binRes.status}` };
      const ab = Buffer.from(await retry.arrayBuffer());
      return { ok: true, buf: ab, mime: retry.headers.get('content-type') || meta.mime_type || '', size: ab.length };
    }
    const buf = Buffer.from(await binRes.arrayBuffer());
    return { ok: true, buf, mime: binRes.headers.get('content-type') || meta.mime_type || '', size: buf.length };
  } catch (err) {
    return { ok: false, error: '网络错误：' + err.message };
  }
}

/** 从公网 URL 下载媒体（Messenger 附件的 payload.url 等）：失败也不抛异常 */
export async function downloadRemoteMedia({ url, cfg }) {
  if (!url) return { ok: false, error: '缺少媒体地址' };
  try {
    const auth = cfg?.accessToken ? { Authorization: `Bearer ${cfg.accessToken}` } : {};
    const res = await fetch(url, { headers: auth });
    if (!res.ok) {
      // 部分 CDN 带鉴权头反被拒，退一步不带再试
      const retry = cfg?.accessToken ? await fetch(url) : null;
      if (!retry || !retry.ok) return { ok: false, error: `下载媒体失败 HTTP ${res.status}` };
      const ab = Buffer.from(await retry.arrayBuffer());
      return { ok: true, buf: ab, mime: retry.headers.get('content-type') || '', size: ab.length };
    }
    const ab = Buffer.from(await res.arrayBuffer());
    return { ok: true, buf: ab, mime: res.headers.get('content-type') || '', size: ab.length };
  } catch (err) {
    return { ok: false, error: '网络错误：' + err.message };
  }
}

/** 删掉媒体文件与索引（消息被删时用） */
export function removeMedia(id) {
  const m = findMedia(id);
  if (!m) return;
  const abs = mediaAbsPath(m);
  try { if (abs && fs.existsSync(abs)) fs.unlinkSync(abs); } catch { /* 文件已不在 */ }
  db().media = (db().media || []).filter((x) => x.id !== id);
  touch('message');
}
