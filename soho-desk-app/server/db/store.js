/**
 * 存储层：SQLite（better-sqlite3）。
 *
 * 设计取舍：整个业务数据仍然是一份「文档」（customers / pis / quotes / ...），
 * 以单行 JSON 存在 documents 表里，同时把每个集合的行拆进 entities 表做索引，
 * 这样既有事务与并发安全，又不用重写几十处 store.db.xxx 的读取代码。
 *
 * - 写入走事务 + WAL，进程崩溃不会留下半截数据
 * - 每次 save() 记一条 revisions，出问题可以回滚到上一版
 * - 首次启动若存在旧的 data/db.json，自动导入并备份为 db.json.imported-<ts>
 */

import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { DATA_DIR } from '../config.js';

const DB_FILE = path.join(DATA_DIR, 'db.sqlite');
const LEGACY_FILE = path.join(DATA_DIR, 'db.json');

/** 文档里按集合存放的键：这些会被同步到 entities 表 */
const COLLECTIONS = ['customers', 'pis', 'quotes', 'conversations', 'messages', 'tasks', 'attachments', 'media'];

/** 保留的修订版本数（超出后删最旧的） */
const KEEP_REVISIONS = 50;

function openDb() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const conn = new Database(DB_FILE);
  conn.pragma('journal_mode = WAL');
  conn.pragma('synchronous = NORMAL');
  conn.exec(`
    CREATE TABLE IF NOT EXISTS documents (
      id          TEXT PRIMARY KEY,
      data        TEXT NOT NULL,
      rev         INTEGER NOT NULL DEFAULT 1,
      updated_at  TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS entities (
      coll    TEXT NOT NULL,
      id      TEXT NOT NULL,
      sort_at TEXT NOT NULL DEFAULT '',
      body    TEXT NOT NULL,
      PRIMARY KEY (coll, id)
    );
    CREATE INDEX IF NOT EXISTS ix_entities_coll_sort ON entities (coll, sort_at);
    CREATE TABLE IF NOT EXISTS revisions (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      rev        INTEGER NOT NULL,
      data       TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);
  return conn;
}

/** 集合内每行的排序游标：用于按时间倒序取列表（messages/conversations） */
function sortAtOf(row) {
  if (!row || typeof row !== 'object') return '';
  return String(row.lastAt || row.ts || row.at || row.createdAt || row.date || '');
}

/** 读旧 JSON 文件并改名备份，保证只导入一次 */
function takeLegacy() {
  if (!fs.existsSync(LEGACY_FILE)) return null;
  try {
    const raw = fs.readFileSync(LEGACY_FILE, 'utf8');
    const data = JSON.parse(raw);
    const bak = `${LEGACY_FILE}.imported-${Date.now()}`;
    fs.renameSync(LEGACY_FILE, bak);
    console.log('[store] 已从旧 db.json 导入数据，原文件备份为', path.basename(bak));
    return data;
  } catch (err) {
    const bak = `${LEGACY_FILE}.broken-${Date.now()}`;
    try { fs.renameSync(LEGACY_FILE, bak); } catch { /* ignore */ }
    console.error('[store] db.json 解析失败，已备份到', path.basename(bak), err.message);
    return null;
  }
}

export function createStore(seedFactory, { migrate } = {}) {
  const conn = openDb();

  const getDoc = conn.prepare('SELECT data, rev FROM documents WHERE id = ?');
  const putDoc = conn.prepare(`
    INSERT INTO documents (id, data, rev, updated_at) VALUES ('main', ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET data = excluded.data, rev = excluded.rev, updated_at = excluded.updated_at
  `);
  const delEntities = conn.prepare('DELETE FROM entities WHERE coll = ?');
  const insEntity = conn.prepare('INSERT INTO entities (coll, id, sort_at, body) VALUES (?, ?, ?, ?)');
  const insRev = conn.prepare('INSERT INTO revisions (rev, data, created_at) VALUES (?, ?, ?)');
  const trimRev = conn.prepare(`DELETE FROM revisions WHERE id NOT IN (SELECT id FROM revisions ORDER BY id DESC LIMIT ${KEEP_REVISIONS})`);

  /** 文档 + 索引表在同一个事务里落盘 */
  const persist = conn.transaction((data, revTimestamp) => {
    const json = JSON.stringify(data);
    putDoc.run(json, revTimestamp, new Date().toISOString());
    COLLECTIONS.forEach((coll) => {
      const rows = Array.isArray(data[coll]) ? data[coll] : [];
      delEntities.run(coll);
      rows.forEach((row) => {
        if (!row || typeof row !== 'object') return;
        insEntity.run(coll, String(row.id || ''), sortAtOf(row), JSON.stringify(row));
      });
    });
    insRev.run(revTimestamp, json, new Date().toISOString());
    trimRev.run();
  });

  let rev = 0;
  let db;
  const row = getDoc.get('main');

  if (row) {
    db = JSON.parse(row.data);
    rev = row.rev;
  } else {
    db = takeLegacy() || seedFactory();
  }

  // 结构补全 / 旧数据迁移（与文件版行为一致，幂等）
  const migrated = typeof migrate === 'function' ? migrate(db) : false;

  if (!row || migrated) {
    rev += 1;
    persist(db, rev);
  }

  return {
    get db() { return db; },
    get revision() { return rev; },
    save() {
      rev += 1;
      persist(db, rev);
    },
    reset(next) {
      db = next;
      rev += 1;
      persist(db, rev);
    },
    /** 上一版快照，用于误操作回滚 */
    previous() {
      const r = conn.prepare('SELECT data FROM revisions ORDER BY id DESC LIMIT 1 OFFSET 1').get();
      return r ? JSON.parse(r.data) : null;
    },
    close() { conn.close(); },
    info() {
      const size = fs.existsSync(DB_FILE) ? fs.statSync(DB_FILE).size : 0;
      const counts = Object.fromEntries(
        COLLECTIONS.map((c) => [c, conn.prepare('SELECT COUNT(*) AS n FROM entities WHERE coll = ?').get(c).n]),
      );
      return { file: DB_FILE, engine: 'sqlite', size, revision: rev, counts };
    },
  };
}

export const DB_PATH = DB_FILE;
export const LEGACY_DB_PATH = LEGACY_FILE;
