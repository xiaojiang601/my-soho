/** PI 成本区：读、写、以及单票毛利明细 */

import { db, touch } from '../db/index.js';
import { ok, fail, wrap } from '../lib/http.js';
import { num, piTotal, piPaid } from '../lib/money.js';
import { COST_KEYS, piProfit, costTotal, agingBuckets } from '../services/profit.js';

export function registerCostRoutes(app) {
  app.get('/api/cost/keys', wrap((req, res) => ok(res, COST_KEYS)));

  /** 更新某张 PI 的成本 */
  app.put('/api/pis/:id/cost', wrap((req, res) => {
    const p = db().pis.find((x) => x.id === req.params.id);
    if (!p) return fail(res, 404, 'PI 不存在');
    const b = req.body || {};
    p.cost ||= {};
    COST_KEYS.forEach((k) => {
      if (k.key in b) p.cost[k.key] = num(b[k.key]);
    });
    if (b.note != null) p.cost.note = String(b.note);
    touch();
    return ok(res, { cost: p.cost, profit: piProfit(p, db().rates) });
  }));

  /** 单票毛利明细：收入 / 各项成本 / 毛利 / 毛利率 / 已收 */
  app.get('/api/pis/:id/profit', wrap((req, res) => {
    const p = db().pis.find((x) => x.id === req.params.id);
    if (!p) return fail(res, 404, 'PI 不存在');
    const rates = db().rates || {};
    const total = piTotal(p);
    const paid = piPaid(p);
    const profit = piProfit(p, rates);
    ok(res, {
      piId: p.id,
      no: p.no,
      cur: p.cur,
      total,
      paid,
      gap: total - paid,
      costItems: COST_KEYS.map((k) => ({ ...k, value: num(p.cost?.[k.key]) })),
      costCNY: costTotal(p.cost),
      ...profit,
      // 提示：成本没填时前端要显式提示，不能显示 0
      hint: profit.known ? '' : '未填成本，无法计算毛利',
    });
  }));

  /** 应收账龄 */
  app.get('/api/aging', wrap((req, res) => ok(res, agingBuckets())));
}
