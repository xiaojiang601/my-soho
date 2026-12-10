import crypto from 'node:crypto';

/**
 * 极简账号密码登录（单用户，够 SOHO 用）
 * - 口令只存 salt + sha256，db.json 里不出现明文
 * - 会话 token 放内存，重启需要重新登录（不把 token 写进备份文件）
 * - 默认账号 admin / admin，首次登录后可在设置页改密码
 */

export const DEFAULT_USER = 'admin';
export const DEFAULT_PASS = 'admin';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 小时

const hashOf = (salt, pass) => crypto.createHash('sha256').update(`${salt}:${pass}`).digest('hex');

function safeEqual(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

/** 结构补全：没有 auth 字段就用默认账号建一份 */
export function ensureAuth(settings) {
  settings.auth ||= {};
  const a = settings.auth;
  if (!a.username) a.username = DEFAULT_USER;
  if (!a.salt || !a.hash) {
    a.salt = crypto.randomBytes(8).toString('hex');
    a.hash = hashOf(a.salt, DEFAULT_PASS);
    a.updatedAt = new Date().toISOString();
    a.defaultPassword = true;
  }
  if (typeof a.defaultPassword !== 'boolean') a.defaultPassword = false;
  return a;
}

export function verifyLogin(settings, username, password) {
  const a = ensureAuth(settings);
  const user = String(username || '').trim();
  if (!user || !password) return false;
  const okUser = safeEqual(user, a.username);
  const okPass = safeEqual(hashOf(a.salt, String(password)), a.hash);
  return okUser && okPass;
}

export function changePassword(settings, next) {
  const a = ensureAuth(settings);
  a.salt = crypto.randomBytes(8).toString('hex');
  a.hash = hashOf(a.salt, String(next));
  a.updatedAt = new Date().toISOString();
  a.defaultPassword = String(next) === DEFAULT_PASS;
  return a;
}

/* ---------------- 会话 ---------------- */

const sessions = new Map(); // token -> { user, exp }

const sweep = () => {
  const now = Date.now();
  for (const [t, s] of sessions) if (s.exp < now) sessions.delete(t);
};

export function createSession(username) {
  sweep();
  const token = crypto.randomBytes(24).toString('hex');
  const exp = Date.now() + SESSION_TTL_MS;
  sessions.set(token, { user: username, exp });
  return { token, exp, expiresAt: new Date(exp).toISOString() };
}

export function readSession(token) {
  if (!token) return null;
  const s = sessions.get(token);
  if (!s) return null;
  if (s.exp < Date.now()) { sessions.delete(token); return null; }
  return s;
}

export function destroySession(token) {
  if (token) sessions.delete(token);
}

export function sessionCount() {
  sweep();
  return sessions.size;
}

/** 从 Authorization: Bearer xxx 或 ?token=xxx 取（SSE 不能自定义请求头） */
export function tokenFrom(req) {
  const h = req.headers?.authorization || '';
  const m = /^Bearer\s+(.+)$/i.exec(h);
  if (m) return m[1].trim();
  const q = req.query?.token;
  return typeof q === 'string' ? q.trim() : '';
}

/* ---------------- 登录失败限流 ---------------- */

const hits = new Map(); // ip -> { count, first }
const WINDOW_MS = 5 * 60 * 1000;
const MAX_HITS = 10;

export function loginBlocked(ip) {
  const h = hits.get(ip);
  if (!h) return 0;
  if (Date.now() - h.first > WINDOW_MS) { hits.delete(ip); return 0; }
  return h.count >= MAX_HITS ? Math.ceil((WINDOW_MS - (Date.now() - h.first)) / 1000) : 0;
}

export function noteLoginFailure(ip) {
  const h = hits.get(ip);
  if (!h || Date.now() - h.first > WINDOW_MS) hits.set(ip, { count: 1, first: Date.now() });
  else h.count += 1;
}

export function clearLoginFailures(ip) {
  hits.delete(ip);
}
