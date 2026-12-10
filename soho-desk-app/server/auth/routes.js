/**
 * 登录 / 会话 / 改密路由。
 *
 * 分两组导出：公开组挂在鉴权中间件之前，私有组挂在之后。
 */

import { db, store } from '../db/index.js';
import { ok, fail } from '../lib/http.js';
import {
  ensureAuth, verifyLogin, changePassword,
  createSession, readSession, destroySession, tokenFrom,
  loginBlocked, noteLoginFailure, clearLoginFailures,
} from './password.js';

const authState = () => ensureAuth(db().settings);

/** 公开：查看登录状态、登录、退出 */
export function registerPublicAuthRoutes(app) {
  app.get('/api/auth/status', (req, res) => {
    const s = readSession(tokenFrom(req));
    const a = authState();
    ok(res, { authenticated: !!s, username: s?.user || '', defaultPassword: !!a.defaultPassword });
  });

  app.post('/api/auth/login', (req, res) => {
    const ip = req.ip || '';
    const wait = loginBlocked(ip);
    if (wait) return fail(res, 429, `失败次数太多，${wait} 秒后再试`);
    const { username, password } = req.body || {};
    if (!verifyLogin(db().settings, username, password)) {
      noteLoginFailure(ip);
      return fail(res, 401, '账号或密码不对');
    }
    clearLoginFailures(ip);
    const a = authState();
    const sess = createSession(a.username);
    store.save();
    return ok(res, {
      token: sess.token, username: a.username, expiresAt: sess.expiresAt,
      defaultPassword: !!a.defaultPassword,
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    destroySession(tokenFrom(req));
    ok(res, { loggedOut: true });
  });
}

/** 私有：当前账号信息、改密 */
export function registerAuthRoutes(app) {
  app.get('/api/auth/me', (req, res) => {
    const a = authState();
    ok(res, { username: a.username, defaultPassword: !!a.defaultPassword, updatedAt: a.updatedAt || '' });
  });

  app.post('/api/auth/change-password', (req, res) => {
    const { oldPassword, newPassword } = req.body || {};
    if (!verifyLogin(db().settings, authState().username, oldPassword)) return fail(res, 401, '原密码不对');
    const next = String(newPassword || '');
    if (next.length < 4) return fail(res, 400, '新密码至少 4 位');
    if (next === String(oldPassword)) return fail(res, 400, '新密码不能和原密码一样');
    const a = changePassword(db().settings, next);
    store.save();
    return ok(res, { username: a.username, defaultPassword: !!a.defaultPassword, updatedAt: a.updatedAt });
  });
}
