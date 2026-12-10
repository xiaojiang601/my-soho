/** 数据导入 / 恢复示例 / 清空 / 导出备份 */

import { db, touch, reset } from '../db/index.js';
import { buildSeed } from '../db/seed.js';
import { ok, fail, wrap } from '../lib/http.js';
import { today } from '../lib/time.js';

export function registerAdminRoutes(app) {
  app.post('/api/import', wrap((req, res) => {
    const b = req.body || {};
    if (!Array.isArray(b.customers)) return fail(res, 400, '不是有效的备份结构（缺 customers）');
    db().customers = b.customers;
    db().pis = b.pis || [];
    db().quotes = b.quotes || [];
    // v2.1 起备份里还有会话 / 消息 / 跟进记录 / 附件索引 / 自建待办与静音记录。
    // 早期备份没有这些键，缺省成空数组即可，不能因为字段缺失整包拒绝。
    if (Array.isArray(b.conversations)) db().conversations = b.conversations;
    if (Array.isArray(b.messages)) db().messages = b.messages;
    if (Array.isArray(b.tasks)) db().tasks = b.tasks;
    if (Array.isArray(b.attachments)) db().attachments = b.attachments;
    if (b.taskMutes && typeof b.taskMutes === 'object') db().taskMutes = b.taskMutes;
    if (b.settings?.cadence) db().settings.cadence = { ...db().settings.cadence, ...b.settings.cadence };
    if (b.settings?.reminders) db().settings.reminders = { ...db().settings.reminders, ...b.settings.reminders };
    if (b.rates) db().rates = { ...db().rates, ...b.rates };
    if (Array.isArray(b.owners) && b.owners.length) db().owners = b.owners;
    if (b.owner) db().owner = b.owner;
    touch();
    return ok(res, {
      customers: db().customers.length,
      pis: db().pis.length,
      quotes: db().quotes.length,
      conversations: db().conversations.length,
      messages: db().messages.length,
      tasks: db().tasks.length,
      attachments: db().attachments.length,
    });
  }));

  app.post('/api/admin/reset', wrap((req, res) => {
    const mode = req.body?.mode === 'seed' ? 'seed' : 'empty';
    if (mode === 'seed') {
      // 恢复示例数据只重置业务数据，保留凭证与偏好（API Key / 渠道凭证 / 卖方信息 / 汇率 / 成员）
      const cur = db();
      const seeded = buildSeed();
      seeded.owner = cur.owner;
      seeded.owners = cur.owners;
      seeded.rates = cur.rates;
      seeded.settings = {
        ...seeded.settings,
        ...cur.settings,
        demo: true,
        channels: cur.settings.channels || seeded.settings.channels,
        translate: { ...seeded.settings.translate, ...(cur.settings.translate || {}) },
        llm: cur.settings.llm || seeded.settings.llm,
      };
      reset(seeded);
    } else {
      const cur = db();
      reset({
        ...cur,
        customers: [], pis: [], quotes: [], conversations: [], messages: [],
        settings: { ...cur.settings, demo: false, channels: { whatsapp: {}, messenger: {} } },
      });
    }
    ok(res, { mode });
  }));

  app.get('/api/backup', wrap((req, res) => {
    res.setHeader('Content-Disposition', `attachment; filename="soho-desk-backup-${today()}.json"`);
    res.json(db());
  }));
}
