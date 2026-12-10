/** 运行期常量：端口、静态资源目录、数据文件位置 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

export const SERVER_DIR = here;
export const PORT = Number(process.env.PORT || 5273);
export const WEB_DIST = path.join(here, '..', 'web', 'dist');
export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const DATA_FILE = path.join(DATA_DIR, 'db.json');
