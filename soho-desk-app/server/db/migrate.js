/**
 * 结构补全与旧数据迁移。
 *
 * 单独成文件的原因：store.js 只负责「怎么存」，这里负责「老数据怎么变成新结构」。
 * 所有分支都必须幂等——每次启动都会跑一遍，不能因为跑两次就改坏数据。
 *
 * 返回 true 表示发生了迁移，调用方据此决定要不要回写。
 */

import { uid, nowISO } from '../lib/id.js';

/** 默认跟进节奏（天）：按客户阶段给不同间隔，新询盘要快、成交客户按季度 */
export const DEFAULT_CADENCE = {
  意向: 2,
  跟进中: 4,
  已成交: 30,
  已流失: 90,
};

/** 订单执行节点：按行业通用顺序，节点日期为空即未到达 */
export const MILESTONE_KEYS = [
  { key: 'confirmed', label: '订单确认', hint: '客户回签 PI' },
  { key: 'producing', label: '排产', hint: '下厂排单' },
  { key: 'produced', label: '完工', hint: '生产完成' },
  { key: 'inspection', label: '验货', hint: 'QC / 客检' },
  { key: 'booking', label: '订舱', hint: 'SO 拿到' },
  { key: 'cutoff', label: '截关', hint: 'VGM / 截单' },
  { key: 'departed', label: '开船', hint: 'ETD' },
  { key: 'arrived', label: '到港', hint: 'ETA' },
  { key: 'cleared', label: '清关', hint: '清关放行' },
  { key: 'delivered', label: '签收', hint: '客户签收' },
];

export function migrate(db) {
  let changed = false;
  const mark = () => { changed = true; };

  db.customers ||= [];
  db.pis ||= [];
  db.quotes ||= [];
  db.conversations ||= [];
  db.messages ||= [];
  db.tasks ||= [];
  db.attachments ||= [];
  db.media ||= [];
  db.owners ||= [db.owner || '我'];
  db.settings ||= {};
  db.sheetLabels ||= {};
  db.piLabels ||= {};

  const s = db.settings;
  s.translate ||= { provider: 'mock', target: 'zh', auto: true, llm: {}, deepl: {} };
  s.llm ||= { active: 'deepseek', failover: true, providers: [] };
  s.channels ||= { whatsapp: {}, messenger: {} };
  s.webhookBase ||= '';

  // 跟进节奏与提醒阈值：这些是产品默认值，用户可在设置里改
  if (!s.cadence) {
    s.cadence = { ...DEFAULT_CADENCE };
    mark();
  }
  if (!s.reminders) {
    s.reminders = {
      enabled: true,
      followDays: 0,        // 跟进日到了就提醒（0 = 当天）
      shipWarningDays: 7,   // 交期前多少天预警
      quoteExpireDays: 5,   // 报价到期前几天预警
      replyHours: 24,       // 客户消息多久没回算超时
      unreceivableDays: 30, // 应收超期多少天算逾期
      desktop: true,        // 浏览器通知
    };
    mark();
  }

  // 旧跟进记录补 id / at / type，供时间轴排序与单条编辑删除
  db.customers.forEach((c) => {
    c.logs ||= [];
    if (c.cadenceDays === undefined) { c.cadenceDays = 0; mark(); }
    c.logs.forEach((l) => {
      if (!l.id) { l.id = uid('lg'); mark(); }
      if (!l.at) { l.at = `${String(l.d || nowISO()).slice(0, 10)}T09:00:00.000Z`; mark(); }
      if (!l.type) { l.type = 'note'; mark(); }
    });
  });

  // 旧报价记录补 items / 单号 / 条款，供报价单打印
  db.quotes.forEach((q, i) => {
    // 老报价只有日期，补 00:00:00 让列表和轨迹显示同一套时间，不再落假时刻
    const raw = String(q.date || '');
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) { q.date = `${raw} 00:00:00`; mark(); }
    if (!Array.isArray(q.items) || !q.items.length) {
      q.items = [{ d: q.product || '未命名', q: Number(q.qty) || 0, u: Number(q.price) || 0 }];
      mark();
    }
    if (!q.no) {
      const day = String(q.date || nowISO().slice(0, 10));
      q.no = `QT-${day.replace(/-/g, '')}-${String(i + 1).padStart(2, '0')}`;
      mark();
    }
    if (q.lang === undefined) { q.lang = ''; mark(); }
    if (q.incoterm === undefined) { q.incoterm = 'FOB'; mark(); }
  });

  db.pis.forEach((p) => {
    if (p.lang === undefined) { p.lang = ''; mark(); }
    // 执行节点：老 PI 只按订单状态推断「连续到达」的节点，不臆造跳跃的日期
    // 例如「已完成」= 确认→排产→完工→开船→到港→签收 都到过，中间拼箱细节不猜
    if (!Array.isArray(p.milestones)) {
      p.milestones = MILESTONE_KEYS.map((m) => ({ key: m.key, date: '', note: '' }));
      const reached = {
        待确认: ['confirmed'],
        生产中: ['confirmed', 'producing'],
        待发货: ['confirmed', 'producing', 'produced', 'inspection', 'booking'],
        已完成: ['confirmed', 'producing', 'produced', 'inspection', 'booking', 'cutoff', 'departed', 'arrived', 'cleared', 'delivered'],
      }[p.order] || ['confirmed'];
      (p.milestones || []).forEach((m) => {
        if (reached.includes(m.key)) m.date = p.date || '';
      });
      mark();
    }
    // 成本区：为空表示"未填成本"，毛利显示为未知而不是 0
    if (!p.cost) { p.cost = { purchase: 0, freight: 0, insurance: 0, customs: 0, bank: 0, commission: 0, note: '' }; mark(); }
    // 单证补充信息：提单号、船名、柜号、报关单号
    if (!p.shipDoc) { p.shipDoc = { blNo: '', vessel: '', container: '', customsNo: '', portLoading: '', portDischarge: '' }; mark(); }
    // 包装单证：件数 / 毛净重 / 体积 / HS / 产地 / 唛头 / 付款条件
    // 老数据与新建 PI 都可能缺，缺什么补什么（只补空缺字段，不覆盖已填内容）
    if (!p.packing || typeof p.packing !== 'object') {
      p.packing = { cartons: '', gw: '', nw: '', cbm: '', hsCode: '', origin: 'CHINA', marks: '', payment: '' };
      mark();
    } else {
      const base = { cartons: '', gw: '', nw: '', cbm: '', hsCode: '', origin: 'CHINA', marks: '', payment: '' };
      let touched = false;
      Object.keys(base).forEach((k) => {
        if (p.packing[k] === undefined) { p.packing[k] = base[k]; touched = true; }
      });
      if (touched) mark();
    }
    if (!Array.isArray(p.attachments)) { p.attachments = []; mark(); }
  });

  // 客户档案补单证字段：收货人 / 通知方 / 唛头 / HS / 默认付款条件
  db.customers.forEach((c) => {
    if (c.doc === undefined) {
      c.doc = { consignee: '', notify: '', marks: '', hsCode: '', payment: '30% T/T in advance, balance before shipment', port: '' };
      mark();
    }
    if (c.level === undefined) { c.level = 'B'; mark(); }
    if (c.tags === undefined) { c.tags = []; mark(); }
    if (c.contacts === undefined) { c.contacts = []; mark(); }
  });

  // 消息补 kind：老数据只有 text / template，统一成枚举，前端渲染只认 kind
  db.messages.forEach((m) => {
    if (!m.kind) { m.kind = m.templateId || m.kind === 'template' ? 'template' : 'text'; mark(); }
    if (m.mediaId === undefined) { m.mediaId = ''; mark(); }
  });

  // 渠道配置补全：webhook 验签需要 appSecret，媒体外发需要 verifyToken/公开基地址
  ['whatsapp', 'messenger'].forEach((k) => {
    const c = s.channels[k] || (s.channels[k] = {});
    ['phoneNumberId', 'accessToken', 'appSecret', 'verifyToken', 'pageId', 'pageAccessToken', 'apiVersion'].forEach((f) => {
      if (c[f] === undefined) { c[f] = ''; mark(); }
    });
  });

  return changed;
}
