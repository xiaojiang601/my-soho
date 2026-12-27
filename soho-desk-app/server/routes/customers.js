/** 客户：建档、编辑、删除、跟进记录（增改删）、全量轨迹 */

import { db, uid, nowISO, touch } from '../db/index.js';
import { ok, fail, wrap } from '../lib/http.js';
import { num } from '../lib/money.js';
import { today, addDays, diffDays as daysBetween } from '../lib/time.js';
import { newLog, stampFor, custTimeline } from '../services/timeline.js';
import { cadenceOf } from '../services/todos.js';

function buildCustomer(body) {
    const c = {
      id: uid('c'), logs: [], createdAt: nowISO(),
      company: body.company || body.name, name: body.name || '',
      country: body.country || '', city: body.city || '',
      tz: num(body.tz), email: body.email || '', phone: body.phone || '',
      stage: body.stage || '意向', next: body.next || '',
      owner: body.owner || db().owner, notes: body.notes || '',
      level: body.level || 'B', tags: [], contacts: [], cadenceDays: Math.max(0, num(body.cadenceDays)),
      doc: { consignee: '', notify: '', marks: '', hsCode: '', payment: '30% T/T in advance, balance before shipment', port: '' },
    };
    // 建档时就能填标签与单证默认值（客户表单里这两块已经开放），
    // 否则用户填了一堆单证信息点保存后全丢，必须再进一次编辑。
    if (Array.isArray(body.tags)) {
      c.tags = body.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 10);
    }
    if (body.doc && typeof body.doc === 'object') {
      ['consignee', 'notify', 'marks', 'hsCode', 'payment', 'port'].forEach((k) => {
        if (k in body.doc) c.doc[k] = String(body.doc[k] ?? '');
      });
    }
    return c;
}

export function registerCustomerRoutes(app) {
  if (process.env.VITE_SITE_MANAGEMENT_ENABLED !== 'false') {
    app.post('/api/site/customer', wrap((req, res) => {
      const {id, email, name, company, country, summary, customerId} = req.body || {};
      if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/i.test(id) ||
          ![email,name,company,country].every(v => typeof v === 'string' && v.length <= 200) ||
          !name.trim() || !/^\S+@\S+$/.test(email) ||
          typeof summary !== 'string' || summary.length > 12000)
        return fail(res,400,'询盘资料不完整');
      const customers = db().customers;
      const prior = customers.find(c => c.siteInquiries?.includes(id));
      if (prior) return ok(res,{id:prior.id, repeated:true});
      const matches = customers.filter(c => String(c.email || '').trim().toLowerCase() === email.toLowerCase());
      let target = matches.find(c => c.id === customerId);
      if (!target && (matches.length || customerId)) return fail(res,409,'客户信息已变化，请刷新并重新确认关联');
      if (!target) {
        target = buildCustomer({company,name,email,country,next:today(),tags:['寰宇独立站']});
        customers.push(target);
      }
      (target.siteInquiries ||= []).push(id);
      (target.logs ||= []).push(newLog('网站询盘 ' + id + ' · ' + name + ' · ' + summary));
      touch();
      return ok(res,{id:target.id});
    }));
  }

  app.get('/api/customers', wrap((req, res) => ok(res, db().customers)));

  app.post('/api/customers', wrap((req, res) => {
    const body = req.body || {};
    if (!body.company && !body.name) return fail(res, 400, '公司或联系人至少填一个');
    const c = buildCustomer(body);
    db().customers.push(c);
    touch();
    return ok(res, c);
  }));

  app.put('/api/customers/:id', wrap((req, res) => {
    const c = db().customers.find((x) => x.id === req.params.id);
    if (!c) return fail(res, 404, '客户不存在');
    const oldStage = c.stage;
    const allow = ['company', 'name', 'country', 'city', 'tz', 'email', 'phone', 'stage', 'next', 'owner', 'notes', 'level'];
    allow.forEach((k) => { if (k in req.body) c[k] = k === 'tz' ? num(req.body[k]) : req.body[k]; });
    // 跟进节奏：0 = 跟随阶段默认；正数 = 该客户单独设定
    if ('cadenceDays' in req.body) c.cadenceDays = Math.max(0, num(req.body.cadenceDays));
    if (Array.isArray(req.body.tags)) c.tags = req.body.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 10);
    // 单证信息：收货人 / 通知方 / 唛头 / HS / 付款条件 / 目的港
    if (req.body.doc && typeof req.body.doc === 'object') {
      c.doc ||= {};
      ['consignee', 'notify', 'marks', 'hsCode', 'payment', 'port'].forEach((k) => {
        if (k in req.body.doc) c.doc[k] = String(req.body.doc[k] ?? '');
      });
    }
    // 多联系人：[{ name, role, email, phone, wechat }]
    if (Array.isArray(req.body.contacts)) {
      c.contacts = req.body.contacts
        .filter((x) => x && (x.name || x.email || x.phone))
        .map((x) => ({
          id: x.id || uid('ct'),
          name: String(x.name || ''),
          role: String(x.role || ''),
          email: String(x.email || ''),
          phone: String(x.phone || ''),
          wechat: String(x.wechat || ''),
        }))
        .slice(0, 10);
    }

    // 阶段变了自动留一条轨迹，避免时间轴上看不出推进过程
    if (c.stage !== oldStage) {
      c.logs ||= [];
      c.logs.push(newLog(`阶段：${oldStage || '未设置'} → ${c.stage}`, undefined, 'stage'));
    }
    touch();
    return ok(res, c);
  }));

  app.delete('/api/customers/:id', wrap((req, res) => {
    const before = db().customers.length;
    db().customers = db().customers.filter((c) => c.id !== req.params.id);
    if (db().customers.length === before) return fail(res, 404, '客户不存在');
    touch();
    return ok(res, { deleted: req.params.id });
  }));

  app.post('/api/customers/:id/logs', wrap((req, res) => {
    const c = db().customers.find((x) => x.id === req.params.id);
    if (!c) return fail(res, 404, '客户不存在');
    const { text, date, next, stage } = req.body || {};
    if (!text) return fail(res, 400, '请填写沟通内容');
    c.logs ||= [];
    c.logs.push(newLog(text, date));
    if (next) c.next = next;
    if (stage && stage !== c.stage) {
      const from = c.stage;
      c.stage = stage;
      c.logs.push(newLog(`阶段：${from || '未设置'} → ${stage}`, date, 'stage'));
    }
    touch();
    return ok(res, c);
  }));

  /** 单条跟进记录：改（内容与日期） */
  app.put('/api/customers/:id/logs/:lid', wrap((req, res) => {
    const c = db().customers.find((x) => x.id === req.params.id);
    if (!c) return fail(res, 404, '客户不存在');
    const l = (c.logs || []).find((x) => x.id === req.params.lid);
    if (!l) return fail(res, 404, '跟进记录不存在');
    const { text, date } = req.body || {};
    if (typeof text === 'string' && text.trim()) l.x = text.trim();
    if (date && date !== l.d) {
      const s = stampFor(date);
      l.d = s.d;
      l.at = s.at;
      l.t = s.t;
    }
    touch();
    return ok(res, c);
  }));

  /** 单条跟进记录：删 */
  app.delete('/api/customers/:id/logs/:lid', wrap((req, res) => {
    const c = db().customers.find((x) => x.id === req.params.id);
    if (!c) return fail(res, 404, '客户不存在');
    const before = (c.logs || []).length;
    c.logs = (c.logs || []).filter((x) => x.id !== req.params.lid);
    if (c.logs.length === before) return fail(res, 404, '跟进记录不存在');
    touch();
    return ok(res, c);
  }));

  /** 客户全量轨迹 */
  app.get('/api/customers/:id/timeline', wrap((req, res) => {
    const c = db().customers.find((x) => x.id === req.params.id);
    if (!c) return fail(res, 404, '客户不存在');
    ok(res, custTimeline(c));
  }));

  /**
   * 跟进详情：下一步该做什么、节奏多少天、上次接触是什么时候。
   * 客户页与待办页共用这一份判断，避免两处算出来不一致。
   */
  app.get('/api/customers/:id/followup', wrap((req, res) => {
    const c = db().customers.find((x) => x.id === req.params.id);
    if (!c) return fail(res, 404, '客户不存在');
    const cadence = cadenceOf(c);
    const logs = (c.logs || []).slice().sort((a, b) => String(b.at || b.d).localeCompare(String(a.at || a.d)));
    const last = logs[0];
    const gap = last?.d ? daysBetween(last.d, today()) : null;
    ok(res, {
      customerId: c.id,
      cadenceDays: cadence,
      cadenceIsCustom: Number(c.cadenceDays) > 0,
      next: c.next || '',
      lastLog: last ? { d: last.d, x: last.x, type: last.type } : null,
      daysSinceLast: gap,
      logCount: logs.length,
      // 建议下次跟进日：有 next 用 next，没有就按最后接触 + 节奏推算
      suggestedNext: c.next || (last?.d ? addDays(last.d, cadence) : addDays(today(), cadence)),
    });
  }));
}
