/** /api/state 与实时推送端点 */

import { ok, wrap } from '../lib/http.js';
import { sseHandler } from '../lib/events.js';
import { publicState } from '../services/stateView.js';

export function registerStateRoutes(app) {
  app.get('/api/state', wrap((req, res) => ok(res, publicState())));

  // SSE 需要 ?token=xxx（EventSource 不能自定义请求头），鉴权中间件已支持
  app.get('/api/events', sseHandler);
}
