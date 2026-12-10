/**
 * 附件中心：证书、图纸、提单、客户回签件。
 *
 * 存法：文件落在 data/uploads/<yyyy-mm>/<id>-<安全文件名>，元数据进 db.attachments。
 * 不把二进制塞进 SQLite 的原因：备份一份 db 只有几 MB，塞了附件会变成几百 MB，
 * 备份、迁移、回滚都变慢；文件目录单独打包更实际。
 *
 * 安全：
 *  - 文件名只保留 ASCII 与中英文字符，去掉路径分隔符，杜绝 ../ 穿越
 *  - 类型白名单（PDF / 图片 / Office），可执行文件一律拒绝
 *  - 单文件上限 20MB
 *  - 下载时 Content-Disposition 用 attachment，避免浏览器直接渲染 HTML/SVG
 */

import fs from 'node:fs';
import path from 'node:path';
import { db, uid, touch } from '../db/index.js';
import { ok, fail, wrap } from '../lib/http.js';
import { DATA_DIR } from '../config.js';

const UP_DIR = path.join(DATA_DIR, 'uploads');
const MAX_SIZE = 20 * 1024 * 1024;

const ALLOW = {
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.zip': 'application/zip',
  '.txt': 'text/plain',
  '.csv': 'text/csv',
};

/** 文件名净化：只留字母数字与中英文，其余换成下划线 */
function safeName(name) {
  const base = path.basename(String(name || 'file'));
  const cleaned = base.replace(/[^\w\u4e00-\u9fa5.\-]/g, '_').slice(-80);
  return cleaned || 'file';
}

const humanSize = (n) => {
  const v = Number(n) || 0;
  if (v < 1024) return `${v} B`;
  if (v < 1024 ** 2) return `${(v / 1024).toFixed(0)} KB`;
  return `${(v / 1024 ** 2).toFixed(1)} MB`;
};

export function registerAttachmentRoutes(app) {
  /** 列表：按 PI / 客户 / 节点筛选 */
  app.get('/api/attachments', wrap((req, res) => {
    const { piId, customerId, milestone } = req.query;
    const list = (db().attachments || [])
      .filter((a) => (!piId || a.piId === piId)
        && (!customerId || a.customerId === customerId)
        && (!milestone || a.milestone === milestone))
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .map((a) => ({ ...a, sizeText: humanSize(a.size), url: `/api/attachments/${a.id}/raw` }));
    ok(res, list);
  }));

  /**
   * 上传：JSON 里带 base64。不用 multer 的原因是这个项目本来就依赖 express.json，
   * 前端用 FileReader 读成 base64 即可，少一个依赖、少一条攻击面。
   */
  app.post('/api/attachments', wrap((req, res) => {
    const b = req.body || {};
    const name = safeName(b.name);
    const ext = path.extname(name).toLowerCase();
    if (!ALLOW[ext]) return fail(res, 400, `不支持的文件类型 ${ext || '(无扩展名)'}，允许：${Object.keys(ALLOW).join(' ')}`);

    const b64 = String(b.data || '').replace(/^data:[^;]+;base64,/, '');
    if (!b64) return fail(res, 400, '文件内容为空');
    const buf = Buffer.from(b64, 'base64');
    if (!buf.length) return fail(res, 400, '文件内容为空');
    if (buf.length > MAX_SIZE) return fail(res, 400, `文件超过 ${MAX_SIZE / 1024 / 1024}MB`);

    const id = uid('f');
    const month = new Date().toISOString().slice(0, 7);
    const dir = path.join(UP_DIR, month);
    fs.mkdirSync(dir, { recursive: true });
    const stored = path.join(dir, `${id}-${name}`);
    fs.writeFileSync(stored, buf);

    const a = {
      id,
      name,
      stored: path.relative(DATA_DIR, stored),
      size: buf.length,
      mime: ALLOW[ext],
      piId: String(b.piId || ''),
      customerId: String(b.customerId || ''),
      milestone: String(b.milestone || ''),
      kind: String(b.kind || 'other'),
      note: String(b.note || ''),
      createdAt: new Date().toISOString(),
      owner: db().owner,
    };
    db().attachments ||= [];
    db().attachments.push(a);

    // 顺便挂到 PI / 客户的引用数组上，便于其他页面判断"有没有证书"
    if (a.piId) {
      const p = db().pis.find((x) => x.id === a.piId);
      if (p) { p.attachments ||= []; p.attachments.push(id); }
    }
    touch();
    return ok(res, { ...a, sizeText: humanSize(a.size), url: `/api/attachments/${id}/raw` });
  }));

  /** 下载 / 预览原始文件 */
  app.get('/api/attachments/:id/raw', wrap((req, res) => {
    const a = (db().attachments || []).find((x) => x.id === req.params.id);
    if (!a) return fail(res, 404, '附件不存在');
    const abs = path.join(DATA_DIR, a.stored);
    // 再校验一次路径没跑出 uploads 目录
    if (!path.resolve(abs).startsWith(path.resolve(UP_DIR))) return fail(res, 403, '路径非法');
    if (!fs.existsSync(abs)) return fail(res, 404, '文件已丢失（目录被移动或删除）');
    res.setHeader('Content-Type', a.mime || 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(a.name)}`);
    res.setHeader('Cache-Control', 'private, max-age=300');
    fs.createReadStream(abs).pipe(res);
  }));

  app.delete('/api/attachments/:id', wrap((req, res) => {
    const a = (db().attachments || []).find((x) => x.id === req.params.id);
    if (!a) return fail(res, 404, '附件不存在');
    const abs = path.join(DATA_DIR, a.stored);
    try { if (fs.existsSync(abs)) fs.unlinkSync(abs); } catch { /* 文件已不在，删记录即可 */ }
    db().attachments = db().attachments.filter((x) => x.id !== a.id);
    if (a.piId) {
      const p = db().pis.find((x) => x.id === a.piId);
      if (p?.attachments) p.attachments = p.attachments.filter((x) => x !== a.id);
    }
    touch();
    return ok(res, { deleted: a.id });
  }));

  /** 存储占用概览：设置页显示用 */
  app.get('/api/attachments/stats', wrap((req, res) => {
    const list = db().attachments || [];
    const total = list.reduce((s, a) => s + (Number(a.size) || 0), 0);
    ok(res, { count: list.length, total, totalText: humanSize(total), dir: path.relative(process.cwd(), UP_DIR) });
  }));
}
