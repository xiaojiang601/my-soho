/**
 * Express 应用装配：中间件 → 路由 → 静态资源 → 错误兜底。
 * 只负责「怎么拼」，不含任何业务逻辑。
 */

import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { WEB_DIST } from './config.js';
import { registerApiRoutes } from './routes/index.js';
import { requireApiAuth } from './middleware/requireAuth.js';

/** 前端构建产物托管：/assets 长缓存，index.html 不缓存 */
function mountStatic(app) {
  app.use('/assets', express.static(path.join(WEB_DIST, 'assets'), { maxAge: '7d' }));

  // index.html 一律不缓存：否则重建后旧 HTML 会去要已删除的旧 hash，浏览器拿到 404/HTML 就白屏
  app.use(express.static(WEB_DIST, {
    index: false,
    setHeaders(res, filePath) {
      if (filePath.endsWith('.html')) res.setHeader('Cache-Control', 'no-store, must-revalidate');
    },
  }));

  app.get(/^(?!\/api|\/webhooks|\/media-public).*/, (req, res) => {
    // 带扩展名或 /assets/ 开头的是静态文件路径，找不到就真 404，不能拿 index.html 冒充 JS/CSS
    if (req.path.startsWith('/assets/') || /\.[a-z0-9]{1,8}$/i.test(req.path)) {
      return res.status(404).type('text/plain').send('Not found: ' + req.path);
    }
    const index = path.join(WEB_DIST, 'index.html');
    res.setHeader('Cache-Control', 'no-store, must-revalidate');
    if (fs.existsSync(index)) return res.sendFile(index, { cacheControl: false, etag: false, lastModified: false });
    return res.status(200).type('html').send(
      '<!doctype html><meta charset="utf-8"><title>先构建前端</title>'
        + '<div style="font:15px/1.7 system-ui;padding:40px">前端尚未构建。<br>请运行 <code>npm run build</code>，'
        + '或用 <code>npm run dev</code> 启动 Vite 开发服务（默认 5173）。</div>',
    );
  });
}

export function createApp() {
  const app = express();

  app.use(express.json({
    // 附件走 base64 走 JSON，20MB 的原文件会膨胀成约 27MB
    limit: '32mb',
    // Webhook 验签需要原始 body
    verify: (req, _res, buf) => { req.rawBody = buf; },
  }));

  registerApiRoutes(app, { requireApiAuth });
  mountStatic(app);

  app.use((err, _req, res, _next) => {
    console.error('[error]', err);
    res.status(500).json({ ok: false, error: err.message });
  });

  return app;
}
