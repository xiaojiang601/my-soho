/** 运行期常量：端口、静态资源目录、数据文件位置 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

export const SERVER_DIR = here;
export const PORT = Number(process.env.PORT || 5273);

/**
 * 独立站站点 API 根地址（到 /api/v1 为止）。
 * 默认本机 DESK_LOCAL 模式（site-platform/desk.sh 起的 14008）；
 * 跨机或正式部署时用环境变量 SITE_API_BASE 指向别的地址，如 http://api.example.com/api/v1。
 */
const siteBase = (process.env.SITE_API_BASE || 'http://127.0.0.1:14008/api/v1').replace(/\/+$/, '');
export const SITE_API_BASE = /\/api\/v1$/.test(siteBase) ? siteBase : siteBase + '/api/v1';

/** 可选：直接用环境变量提供 64 位十六进制的 desk key；未设置时读 site-platform/.env.desk-key 文件 */
export const SITE_DESK_KEY = (process.env.SITE_DESK_KEY || '').trim();

/**
 * 监听地址：默认 0.0.0.0。
 * Webhook 必须能从公网/内网的回调地址访问，只绑 127.0.0.1 时 Meta 的回调永远打不进来
 * （反向代理在同一台机器上时，代理→本机也是走 127.0.0.1，但容器/内网穿透场景就不通）。
 * 只想本机访问时设 HOST=127.0.0.1。
 */
export const HOST = process.env.HOST || '0.0.0.0';

/** 生产模式：NODE_ENV=production，用于收紧 webhook 验签等安全策略 */
export const IS_PROD = process.env.NODE_ENV === 'production';

export const WEB_DIST = path.join(here, '..', 'web', 'dist');
export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const DATA_FILE = path.join(DATA_DIR, 'db.json');

/** 消息媒体落地目录（入站媒体下载到这里，出站上传也从这里读） */
export const MEDIA_DIR = path.join(DATA_DIR, 'media');
