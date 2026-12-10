/**
 * 订单执行节点：PI 之后那一段「没人管就出事」的时间。
 *
 * 十个节点（确认→签收）用数组存，顺序固定；每个节点只有「日期 + 备注」，
 * 日期为空即未到达。当前节点 = 最后一个有日期的节点。
 *
 * 同时管单证的补充信息（提单号 / 船名 / 柜号 / 报关单号 / 装卸港），
 * 这些字段 CI 与装箱单要用。
 */

import { db, touch } from '../db/index.js';
import { ok, fail, wrap } from '../lib/http.js';
import { today, diffDays } from '../lib/time.js';
import { MILESTONE_KEYS } from '../db/migrate.js';

/** 节点 → 订单状态：只做「向前推进」，不回头改已完成 */
const NODE_TO_ORDER = {
  confirmed: '待确认',
  producing: '生产中',
  produced: '生产中',
  inspection: '生产中',
  booking: '待发货',
  cutoff: '待发货',
  departed: '已完成',
  arrived: '已完成',
  cleared: '已完成',
  delivered: '已完成',
};

function normalize(milestones) {
  const byKey = new Map((milestones || []).map((m) => [m.key, m]));
  return MILESTONE_KEYS.map((k) => {
    const cur = byKey.get(k.key) || {};
    return { key: k.key, date: cur.date || '', note: cur.note || '' };
  });
}

export function registerMilestoneRoutes(app) {
  app.get('/api/milestones/keys', wrap((req, res) => ok(res, MILESTONE_KEYS)));

  /** 某张 PI 的执行进度 */
  app.get('/api/pis/:id/milestones', wrap((req, res) => {
    const p = db().pis.find((x) => x.id === req.params.id);
    if (!p) return fail(res, 404, 'PI 不存在');
    const list = normalize(p.milestones);
    const reached = list.filter((m) => m.date);
    const current = reached.length ? reached[reached.length - 1] : null;
    const next = list.find((m) => !m.date) || null;
    ok(res, {
      piId: p.id,
      list: list.map((m, i) => ({
        ...m,
        idx: i,
        label: MILESTONE_KEYS[i].label,
        hint: MILESTONE_KEYS[i].hint,
        reached: !!m.date,
        isCurrent: current ? m.key === current.key : false,
      })),
      currentKey: current?.key || '',
      nextKey: next?.key || '',
      progress: list.filter((m) => m.date).length / list.length,
      shipDoc: p.shipDoc || {},
    });
  }));

  /** 打一个节点：写日期（默认今天），可带备注，并推进订单状态 */
  app.post('/api/pis/:id/milestones/:key', wrap((req, res) => {
    const p = db().pis.find((x) => x.id === req.params.id);
    if (!p) return fail(res, 404, 'PI 不存在');
    const key = req.params.key;
    if (!MILESTONE_KEYS.some((k) => k.key === key)) return fail(res, 400, '未知的节点');
    const list = normalize(p.milestones);
    const node = list.find((m) => m.key === key);
    node.date = req.body?.date || today();
    if (req.body?.note != null) node.note = String(req.body.note);
    p.milestones = list;

    const target = NODE_TO_ORDER[key];
    if (target && p.order !== '已完成') p.order = target;
    if (key === 'departed') p.order = '已完成';

    touch();
    return ok(res, { milestones: p.milestones, order: p.order });
  }));

  /** 撤销一个节点（点错了 / 填错了日期） */
  app.delete('/api/pis/:id/milestones/:key', wrap((req, res) => {
    const p = db().pis.find((x) => x.id === req.params.id);
    if (!p) return fail(res, 404, 'PI 不存在');
    const list = normalize(p.milestones);
    const node = list.find((m) => m.key === req.params.key);
    if (!node) return fail(res, 404, '未知的节点');
    node.date = '';
    node.note = '';
    p.milestones = list;
    touch();
    return ok(res, { milestones: p.milestones });
  }));

  /** 船务单证信息 */
  app.put('/api/pis/:id/shipdoc', wrap((req, res) => {
    const p = db().pis.find((x) => x.id === req.params.id);
    if (!p) return fail(res, 404, 'PI 不存在');
    p.shipDoc ||= {};
    ['blNo', 'vessel', 'container', 'customsNo', 'portLoading', 'portDischarge'].forEach((k) => {
      if (k in (req.body || {})) p.shipDoc[k] = String(req.body[k] || '');
    });
    touch();
    return ok(res, p.shipDoc);
  }));

  /** 全量在途看板：所有未完成的 PI，按当前节点分组 */
  app.get('/api/pipeline', wrap((req, res) => {
    const day = today();
    const rows = db().pis
      .filter((p) => p.order !== '已完成')
      .map((p) => {
        const list = normalize(p.milestones);
        const reached = list.filter((m) => m.date);
        const current = reached.length ? reached[reached.length - 1] : null;
        const stageIdx = MILESTONE_KEYS.findIndex((k) => k.key === current?.key);
        const nextNode = MILESTONE_KEYS[stageIdx + 1] || null;
        return {
          piId: p.id,
          no: p.no,
          custId: p.custId,
          company: db().customers.find((c) => c.id === p.custId)?.company || '',
          order: p.order,
          ship: p.ship || '',
          shipIn: p.ship ? diffDays(day, p.ship) : null,
          currentKey: current?.key || '',
          currentLabel: current ? MILESTONE_KEYS[stageIdx].label : '未启动',
          currentDate: current?.date || '',
          nextKey: nextNode?.key || '',
          nextLabel: nextNode?.label || '全部完成',
          progress: reached.length / MILESTONE_KEYS.length,
          blNo: p.shipDoc?.blNo || '',
          vessel: p.shipDoc?.vessel || '',
        };
      })
      .sort((a, b) => (a.shipIn ?? 9999) - (b.shipIn ?? 9999));
    ok(res, { rows, today: day, nodes: MILESTONE_KEYS });
  }));
}
