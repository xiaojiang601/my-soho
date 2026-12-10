/**
 * 数据访问入口：全局唯一的 store 实例 + 便捷读写函数。
 * 其他模块只通过这里访问 db，不直接碰数据库文件。
 */

import { createStore } from './store.js';
import { buildSeed } from './seed.js';
import { migrate } from './migrate.js';
import { broadcast } from '../lib/events.js';

export const store = createStore(buildSeed, { migrate });

export const db = () => store.db;

export const save = () => store.save();

/** 保存并通知所有已连接的前端刷新 */
export function touch(type = 'state') {
  save();
  broadcast(type, { rev: Date.now() });
}

/** 重置为另一份数据（恢复示例 / 清空）并广播 */
export function reset(next) {
  store.reset(next);
  broadcast('state', { rev: Date.now() });
}

export { DB_PATH, LEGACY_DB_PATH } from './store.js';
export { uid, nowISO } from '../lib/id.js';
