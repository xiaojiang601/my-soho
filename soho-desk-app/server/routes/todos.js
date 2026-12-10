/**
 * 待办中心路由。
 *
 * GET  /api/todos            待办流 + 统计
 * POST /api/todos            手动建一条待办
 * POST /api/todos/:id/done   完成手动待办
 * POST /api/todos/mute       静音一条规则待办（默认 24h，可 1h / 3d / 7d）
 * POST /api/todos/unmute     清空所有静音
 * GET  /api/todos/notify     轻量轮询：只回未读且紧急的条数与最新一条（前端通知用）
 * GET  /api/todos/badge      角标：bad + warn 数量（10 秒级轮询用，尽量轻）
 */

import { db, uid, touch } from '../db/index.js';
import { ok, fail, wrap } from '../lib/http.js';
import { today } from '../lib/time.js';
import { buildTodos, muteTodo, unmuteAll, manualTodos, reminderCfg } from '../services/todos.js';

export function registerTodoRoutes(app) {
  app.get('/api/todos', wrap((req, res) => {
    const { items, counts, cfg } = buildTodos();
    const manual = manualTodos();
    // 手动待办也参与统计，但不影响规则项排序
    const merged = [...items, ...manual].sort((a, b) => {
      const w = { bad: 0, warn: 1, info: 2 };
      const lv = w[a.level] - w[b.level];
      if (lv !== 0) return lv;
      return (a.daysLate || 0) - (b.daysLate || 0);
    });
    const bySource = merged.reduce((m, it) => {
      m[it.source] = (m[it.source] || 0) + 1;
      return m;
    }, {});
    ok(res, { items: merged, counts: { ...counts, total: merged.length }, bySource, cfg, today: today() });
  }));

  app.post('/api/todos', wrap((req, res) => {
    const b = req.body || {};
    const title = String(b.title || '').trim();
    if (!title) return fail(res, 400, '待办标题不能为空');
    const t = {
      id: uid('t'),
      title,
      note: String(b.note || '').trim(),
      due: b.due || today(),
      customerId: b.customerId || '',
      done: false,
      createdAt: new Date().toISOString(),
    };
    db().tasks ||= [];
    db().tasks.push(t);
    touch();
    return ok(res, t);
  }));

  app.post('/api/todos/:id/done', wrap((req, res) => {
    const t = (db().tasks || []).find((x) => x.id === req.params.id);
    if (!t) return fail(res, 404, '待办不存在');
    t.done = true;
    t.doneAt = new Date().toISOString();
    touch();
    return ok(res, t);
  }));

  app.delete('/api/todos/:id', wrap((req, res) => {
    db().tasks = (db().tasks || []).filter((x) => x.id !== req.params.id);
    touch();
    return ok(res, { deleted: req.params.id });
  }));

  app.post('/api/todos/mute', wrap((req, res) => {
    const key = String(req.body?.key || '');
    if (!key) return fail(res, 400, '缺少待办标识');
    const hours = Number(req.body?.hours) > 0 ? Number(req.body.hours) : 24;
    muteTodo(key, hours);
    touch();
    return ok(res, { key, hours });
  }));

  app.post('/api/todos/unmute', wrap((req, res) => {
    unmuteAll();
    touch();
    return ok(res, { ok: true });
  }));

  /** 桌面通知轮询：只返回需要弹窗的（bad 级且未通知过） */
  app.get('/api/todos/notify', wrap((req, res) => {
    const cfg = reminderCfg();
    if (!cfg.enabled || !cfg.desktop) return ok(res, { enabled: false, items: [] });
    const { items } = buildTodos();
    const seen = db().settings.notified || {};
    const fresh = items.filter((it) => it.level === 'bad' && !seen[it.key]).slice(0, 3);
    if (fresh.length) {
      db().settings.notified ||= {};
      fresh.forEach((it) => { db().settings.notified[it.key] = new Date().toISOString(); });
      // 只写内存、不落盘：通知去重丢了顶多再弹一次，不值得为它写一次库
    }
    ok(res, { enabled: true, items: fresh, counts: buildTodos().counts });
  }));

  app.get('/api/todos/badge', wrap((req, res) => {
    const { counts, cfg } = buildTodos();
    ok(res, { bad: counts.bad, warn: counts.warn, total: counts.total, enabled: cfg.enabled });
  }));
}
