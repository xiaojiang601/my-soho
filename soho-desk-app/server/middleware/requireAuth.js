/** /api 鉴权中间件：token 可来自 Authorization 头或 ?token=（SSE 不能带头） */

import { readSession, tokenFrom } from '../auth/password.js';
import { fail } from '../lib/http.js';

export function requireApiAuth(req, res, next) {
  const session = readSession(tokenFrom(req));
  if (!session) return fail(res, 401, '请先登录');
  req.user = session.user;
  return next();
}
