/** 运行期常量：端口、静态资源目录、数据文件位置 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

export const SERVER_DIR = here;
export const PORT = Number(process.env.PORT || 5273);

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
