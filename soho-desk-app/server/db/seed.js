import { uid } from '../lib/id.js';

const pad = (n) => String(n).padStart(2, '0');
const dstr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const day = (offset) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return dstr(d);
};
const ts = (minutesAgo) => new Date(Date.now() - minutesAgo * 60000).toISOString();
/** 示例单据 / 收款的具体时刻：本地时间转 ISO，轨迹里可直接排序展示 */
const stampAt = (d, hhmmss) => new Date(`${d}T${hhmmss}`).toISOString();

/**
 * 节点字典必须与 server/db/migrate.js 的 MILESTONE_KEYS 保持一致。
 * seed 里按 { key: date } 写更省事，这里展开成完整的 10 节点数组——
 * 后端一律按数组处理（filter/map），少一个节点就会让进度条长度不一致。
 */
const MS_KEYS = ['confirmed', 'producing', 'produced', 'inspection', 'booking', 'cutoff', 'departed', 'arrived', 'cleared', 'delivered'];
const ms = (map = {}) => MS_KEYS.map((key) => ({ key, date: map[key] || '', note: '' }));


export function buildSeed() {
  const customers = [
    {
      id: 'c1', name: 'Michael Braun', company: 'Braun Industrie GmbH', country: 'Germany', city: 'Hamburg',
      tz: 1, email: 'm.braun@braun-industrie.de', phone: '+49 40 8823 1174', stage: '跟进中', next: day(2),
      level: 'A', tags: ['CE认证', '交期敏感'], cadenceDays: 3,
      doc: { consignee: 'Braun Industrie GmbH\nIndustriestrasse 42\n21073 Hamburg, Germany', notify: 'SAME AS CONSIGNEE', marks: 'BRAUN / HAMBURG / C/NO. 1-{n} / MADE IN CHINA', hsCode: '8413600090', payment: '30% T/T in advance, balance before shipment', port: 'Hamburg, Germany' },
      owner: '我', notes: '询 200 台液压泵 HP-200，等 CE 证书扫描件；对交期敏感，要求 30 天内发货。',
      logs: [
        { d: day(-9), x: '发送 HP-200 报价单 FOB Shanghai USD 186/pc，MOQ 200。' },
        { d: day(-3), x: '客户索要 CE 证书与工厂视频，已回复明日提供。' },
      ],
      createdAt: ts(60 * 24 * 12),
    },
    {
      id: 'c2', name: 'Sarah Whitfield', company: 'Northline Supply Co.', country: 'USA', city: 'Chicago',
      tz: -6, email: 's.whitfield@northlinesupply.com', phone: '+1 312 555 0148', stage: '意向', next: day(0),
      level: 'B', tags: ['亚马逊卖家', '价格敏感', '试单'], cadenceDays: 2,
      doc: { consignee: 'Northline Supply Co.\n1200 W Fulton Market, Suite 300\nChicago, IL 60607, USA', notify: 'SAME AS CONSIGNEE', marks: 'NORTHLINE / CHICAGO / C/NO. 1-{n} / MADE IN CHINA', hsCode: '8413600090', payment: '30% T/T in advance, balance before shipment', port: 'Chicago, USA' },
      owner: '我', notes: '亚马逊卖家，先要 50 台试单，若好卖年内追加 500 台。价格敏感。',
      logs: [{ d: day(-2), x: '询价 50 台，问 FOB 价与到芝加哥海运时效。' }],
      createdAt: ts(60 * 24 * 5),
    },
    {
      id: 'c3', name: 'Rajesh Menon', company: 'Kavin Traders', country: 'India', city: 'Mumbai',
      tz: 5.5, email: 'rajesh@kavintraders.in', phone: '+91 98200 44117', stage: '已成交', next: day(5),
      level: 'A', tags: ['老客户', '年采购3-4柜', '付款准时'], cadenceDays: 14,
      doc: { consignee: 'Kavin Traders\nPlot 14, MIDC Industrial Area\nAndheri East, Mumbai 400093, India', notify: 'SAME AS CONSIGNEE', marks: 'KAVIN / NHAVA SHEVA / C/NO. 1-{n} / MADE IN CHINA', hsCode: '8413600090', payment: '30% T/T in advance, 70% before shipment', port: 'Nhava Sheva, India' },
      owner: '同事 A', notes: '老客户，年采购 3-4 柜；付款准时，偏好 T/T 30% 定金。',
      logs: [{ d: day(-1), x: 'PI-20261208-03 已签回，定金 30% 到账。' }],
      createdAt: ts(60 * 24 * 90),
    },
    {
      id: 'c4', name: 'Lucas Almeida', company: 'Almeida Comercial', country: 'Brazil', city: 'Sao Paulo',
      tz: -3, email: 'lucas@almeida.com.br', phone: '+55 11 91234 7788', stage: '跟进中', next: day(-3),
      level: 'C', tags: ['价格敏感', '卡在USD175'], cadenceDays: 5,
      doc: { consignee: 'Almeida Comercial Ltda\nAv. Paulista 1374, Cj 121\n01310-100 Sao Paulo, Brazil', notify: 'SAME AS CONSIGNEE', marks: 'ALMEIDA / SANTOS / C/NO. 1-{n} / MADE IN CHINA', hsCode: '8413600090', payment: '30% T/T in advance, balance before shipment', port: 'Santos, Brazil' },
      owner: '同事 A', notes: '要 60 台，卡在价格，目标价 USD 175；另关心巴西进口关税与 DDP 可能。',
      logs: [{ d: day(-12), x: '第一次还价至 USD 178，未接受。' }],
      createdAt: ts(60 * 24 * 30),
    },
    {
      id: 'c5', name: 'Emma Clarke', company: 'Clarke Tools Ltd', country: 'UK', city: 'Manchester',
      tz: 0, email: 'emma@clarketools.co.uk', phone: '+44 161 224 8890', stage: '已成交', next: day(9),
      level: 'A', tags: ['返单客户', '中性包装', '不要LOGO'], cadenceDays: 30,
      doc: { consignee: 'Clarke Tools Ltd\nUnit 7, Trafford Park\nManchester M17 1AB, United Kingdom', notify: 'SAME AS CONSIGNEE', marks: 'C/T / FELIXSTOWE / C/NO. 1-{n} / MADE IN CHINA', hsCode: '8413600090', payment: '30% T/T in advance, 70% against B/L copy', port: 'Felixstowe, UK' },
      owner: '我', notes: '返单客户，每年 Q1 与 Q4 各一单；要求中性包装，不要品牌 LOGO。',
      logs: [{ d: day(-20), x: '400 台已出运，提单已电放，客户确认收货。' }],
      createdAt: ts(60 * 24 * 200),
    },
    {
      id: 'c6', name: 'Ahmed Al-Farsi', company: 'Gulf Machinery LLC', country: 'UAE', city: 'Dubai',
      tz: 4, email: 'ahmed@gulfmachinery.ae', phone: '+971 50 447 2298', stage: '意向', next: day(4),
      level: 'C', tags: ['展会名片', '待寄样'], cadenceDays: 7,
      doc: { consignee: 'Gulf Machinery LLC\nWarehouse 12, Jebel Ali Free Zone\nDubai, UAE', notify: 'SAME AS CONSIGNEE', marks: 'GULF / JEBEL ALI / C/NO. 1-{n} / MADE IN CHINA', hsCode: '8413600090', payment: '30% T/T in advance, balance before shipment', port: 'Jebel Ali, UAE' },
      owner: '我', notes: '展会名片，做工程机械配件分销，要求先寄样机测试。',
      logs: [],
      createdAt: ts(60 * 24 * 3),
    },
  ];

  /**
   * 示例 PI 带齐 v2.1–v2.3 的新字段，让「执行进度 / 成本毛利 / 单证」在示例数据下即可看见效果。
   * 成本按人民币填（采购价含税、不含退税），这样才能算出真实毛利。
   */
  const pis = [
    {
      id: 'p1', no: 'PI-20261203-01', custId: 'c2', date: day(-7), cur: 'USD', incoterm: 'FOB', deposit: 30,
      order: '生产中', ship: day(18), owner: '我', notes: '首单 50 台，中性彩箱，贴客户唛头。',
      items: [{ d: 'Hydraulic pump HP-200', q: 50, u: 186 }],
      receipts: [{ d: day(-5), a: 2790, at: stampAt(day(-5), '10:15:00') }],
      milestones: ms({ confirmed: day(-7), producing: day(-4) }),
      cost: { purchase: 33000, freight: 1800, insurance: 0, customs: 600, bank: 240, commission: 0, note: '采购价含 13% 增值税' },
      shipDoc: { portLoading: 'Ningbo, China', portDischarge: 'Santos, Brazil', payment: '30% T/T in advance, 70% before shipment' },
      packing: { cartons: 25, gw: 1375, nw: 1250, cbm: 6.8, hsCode: '8413600090', origin: 'Ningbo, China', marks: 'ALMEIDA / SANTOS / C/NO. 1-25 / MADE IN CHINA' },
    },
    {
      id: 'p2', no: 'PI-20261118-02', custId: 'c5', date: day(-22), cur: 'USD', incoterm: 'FOB', deposit: 30,
      order: '已完成', ship: day(-9), owner: '我', notes: '返单，中性包装。',
      items: [{ d: 'Hydraulic pump HP-200', q: 400, u: 172 }],
      receipts: [{ d: day(-20), a: 20640, at: stampAt(day(-20), '09:40:00') }, { d: day(-8), a: 48160, at: stampAt(day(-8), '16:05:00') }],
      milestones: ms({
        confirmed: day(-22), producing: day(-19), produced: day(-15), inspection: day(-14),
        booking: day(-13), cutoff: day(-12), departed: day(-11), arrived: day(-4),
        cleared: day(-3), delivered: day(-2),
      }),
      cost: { purchase: 264000, freight: 12800, insurance: 0, customs: 4600, bank: 1900, commission: 0, note: '大货价，含包装' },
      shipDoc: {
        blNo: 'COSU6391847520', vessel: 'COSCO SHIPPING ARIES / 042E', container: '1x40HQ · CSLU2041893',
        customsNo: '310120260000188234', portLoading: 'Ningbo, China', portDischarge: 'Felixstowe, UK',
        payment: '30% T/T in advance, 70% against B/L copy',
      },
      packing: { cartons: 200, gw: 11000, nw: 10000, cbm: 54.2, hsCode: '8413600090', origin: 'Ningbo, China', marks: 'C/T / FELIXSTOWE / C/NO. 1-200 / MADE IN CHINA' },
    },
    {
      id: 'p3', no: 'PI-20261208-03', custId: 'c3', date: day(-2), cur: 'USD', incoterm: 'CIF', deposit: 30,
      order: '待发货', ship: day(4), owner: '同事 A', notes: 'CIF Nhava Sheva，订舱已完成，等尾款结清放单。',
      items: [{ d: 'Hydraulic pump HP-200', q: 120, u: 179 }],
      receipts: [{ d: day(-1), a: 6444, at: stampAt(day(-1), '11:20:00') }],
      milestones: ms({ confirmed: day(-2), producing: day(-1), produced: day(0), inspection: day(0), booking: day(0) }),
      cost: { purchase: 79200, freight: 6400, insurance: 520, customs: 1400, bank: 560, commission: 0, note: 'CIF 含海运与保险' },
      shipDoc: {
        vessel: 'MAERSK KOWLOON / 118W', container: '1x20GP · MRKU4419027',
        portLoading: 'Ningbo, China', portDischarge: 'Nhava Sheva, India',
        payment: '30% T/T in advance, 70% before shipment',
      },
      packing: { cartons: 60, gw: 3300, nw: 3000, cbm: 16.4, hsCode: '8413600090', origin: 'Ningbo, China', marks: 'RM / NHAVA SHEVA / C/NO. 1-60 / MADE IN CHINA' },
    },
    {
      id: 'p4', no: 'PI-20261110-04', custId: 'c4', date: day(-30), cur: 'USD', incoterm: 'FOB', deposit: 30,
      order: '待确认', ship: day(-2), owner: '同事 A', notes: '客户未回签，交期已过，需重新确认排产。',
      items: [{ d: 'Hydraulic pump HP-200', q: 60, u: 188 }],
      receipts: [],
      milestones: ms(),
      // 故意不填成本：示例里保留一张「未填成本」的 PI，用来展示毛利不会瞎算 0
      cost: { purchase: 0, freight: 0, insurance: 0, customs: 0, bank: 0, commission: 0, note: '等客户回签后再核价' },
    },
  ];

  const quotes = [
    {
      id: 'q1', custId: 'c1', product: 'Hydraulic pump HP-200', cur: 'USD', price: 186, qty: 200,
      cnyBase: 1280, rate: 7.23, date: `${day(-9)} 09:30:00`, valid: 30, owner: '我',
    },
    {
      id: 'q2', custId: 'c4', product: 'Hydraulic pump HP-200', cur: 'USD', price: 178, qty: 60,
      cnyBase: 1240, rate: 7.23, date: `${day(-12)} 14:20:00`, valid: 15, owner: '同事 A',
    },
  ];

  const conversations = [
    {
      id: 'cv1', channel: 'whatsapp', externalId: '4915112345678', name: 'Michael Braun', company: 'Braun Industrie GmbH',
      customerId: 'c1', unread: 2, lastAt: ts(24), demo: true,
    },
    {
      id: 'cv2', channel: 'messenger', externalId: 'psid_6211447790', name: 'Sarah Whitfield', company: 'Northline Supply Co.',
      customerId: 'c2', unread: 1, lastAt: ts(96), demo: true,
    },
    {
      id: 'cv3', channel: 'whatsapp', externalId: '919820044117', name: 'Rajesh Menon', company: 'Kavin Traders',
      customerId: 'c3', unread: 0, lastAt: ts(60 * 26), demo: true,
    },
  ];

  const messages = [
    {
      id: 'm1', convId: 'cv1', dir: 'in', text: "Hello, we received the PI. Our technical team is checking the CE certificate you sent. Could you also confirm the packing dimensions? We need to calculate the warehouse space.",
      lang: 'en', ts: ts(120), status: 'received', channelMsgId: 'wamid.demo1',
      translation: null,
    },
    {
      id: 'm2', convId: 'cv1', dir: 'out', text: '您好，CE 证书是我们自行送检的，编号可以在欧盟数据库核对。包装尺寸是 62×48×39 cm，每箱 1 台，毛重 41 kg。',
      lang: 'zh', ts: ts(100), status: 'sent', channelMsgId: 'wamid.demo2',
      translation: { text: 'The CE certificate was submitted for testing by ourselves; the number can be verified in the EU database. Packing size is 62×48×39 cm, 1 unit per carton, gross weight 41 kg.', provider: 'demo', mocked: false, target: 'zh', ts: ts(100) },
    },
    {
      id: 'm3', convId: 'cv1', dir: 'in', text: 'Thanks. One more question: if we increase to 300 units, what is your best price and lead time?',
      lang: 'en', ts: ts(40), status: 'received', channelMsgId: 'wamid.demo3',
      translation: { text: '谢谢。还有一个问题：如果我们增加到 300 台，你们最好的价格和交期是多少？', provider: 'demo', mocked: false, target: 'zh', ts: ts(38) },
    },
    {
      id: 'm4', convId: 'cv1', dir: 'in', text: 'Also please send the test report in PDF, our QA manager needs it before Friday.',
      lang: 'en', ts: ts(24), status: 'received', channelMsgId: 'wamid.demo4',
      translation: null,
    },
    {
      id: 'm5', convId: 'cv2', dir: 'in', text: "Hi! Saw your listing on Alibaba. Is the 50-unit price still valid? I'm ready to place the trial order this week.",
      lang: 'en', ts: ts(150), status: 'received', channelMsgId: 'mid.demo1',
      translation: { text: '你好！在阿里上看到你们的产品。50 台的价格还有效吗？我这周就可以下试单。', provider: 'demo', mocked: false, target: 'zh', ts: ts(148) },
    },
    {
      id: 'm6', convId: 'cv2', dir: 'out', text: 'Hi Sarah, yes — USD 186/pc FOB Shanghai for 50 units, valid 15 days. Lead time 25 days after deposit.',
      lang: 'en', ts: ts(130), status: 'sent', channelMsgId: 'mid.demo2',
      translation: { text: 'Sarah 你好，是的——50 台 FOB 上海 USD 186/台，报价有效期 15 天。定金后 25 天交货。', provider: 'demo', mocked: false, target: 'zh', ts: ts(130) },
    },
    {
      id: 'm7', convId: 'cv2', dir: 'in', text: 'Great. Please send the PI so I can pay the deposit. Can you ship to Chicago?',
      lang: 'en', ts: ts(96), status: 'received', channelMsgId: 'mid.demo3',
      translation: null,
    },
    {
      id: 'm8', convId: 'cv3', dir: 'out', text: 'PI-20261208-03 已发出，请查收附件。定金到账后我们安排订舱。',
      lang: 'zh', ts: ts(60 * 27), status: 'sent', channelMsgId: 'wamid.demo5',
      translation: { text: 'PI-20261208-03 has been sent, please check the attachment. We will arrange booking once the deposit arrives.', provider: 'demo', mocked: false, target: 'zh', ts: ts(60 * 27) },
    },
    {
      id: 'm9', convId: 'cv3', dir: 'in', text: 'Deposit sent today, please confirm receipt. Also need the CIF Nhava Sheva rate.',
      lang: 'en', ts: ts(60 * 26), status: 'received', channelMsgId: 'wamid.demo6',
      translation: { text: '定金今天已汇出，请确认到账。另外需要 CIF 那瓦舍瓦的价格。', provider: 'demo', mocked: false, target: 'zh', ts: ts(60 * 26) },
    },
  ];

  conversations.forEach((c) => {
    const list = messages.filter((m) => m.convId === c.id).sort((a, b) => a.ts.localeCompare(b.ts));
    c.lastAt = list.length ? list[list.length - 1].ts : ts(0);
  });

  return {
    version: 2,
    createdAt: ts(0),
    owner: '我',
    owners: ['我', '同事 A'],
    rates: { CNY: 1, USD: 7.23, EUR: 7.85, GBP: 9.18, JPY: 0.048, AUD: 4.72, CAD: 5.26, HKD: 0.92 },
    customers, pis, quotes, conversations, messages,
    settings: {
      translate: {
        provider: 'mock',
        target: 'zh',
        outDefault: 'auto',
        auto: false,
        // 自动处理显式开启，避免新环境初始化后未经确认就产生模型费用。
        transcribe: { auto: false },
        llm: { baseUrl: 'https://api.openai.com/v1', apiKey: '', model: 'gpt-4o-mini' },
        deepl: { apiKey: '', endpoint: 'https://api-free.deepl.com/v2/translate' },
      },
      channels: {
        whatsapp: {
          phoneNumberId: '', businessAccountId: '', accessToken: '', appSecret: '', verifyToken: 'soho-wa-verify',
          apiVersion: 'v21.0',
        },
        messenger: { pageId: '', pageAccessToken: '', appSecret: '', verifyToken: 'soho-fb-verify', apiVersion: 'v21.0' },
      },
      webhookBase: '',
      seller: {
        name: 'Ningbo Sunrise Machinery Co., Ltd.',
        address: 'No.1 Road, Yinzhou District, Ningbo, Zhejiang, China',
        tel: '+86 574 8888 6666',
        email: 'sales@sunrise-machinery.com',
        bank: 'Bank of China, Ningbo Branch / A/C 1234 5678 9012 / SWIFT BKCHCNBJ950',
      },
      demo: true,
      // 账号密码这里留空，首次启动由 ensureAuth() 生成（默认 admin/admin）
      auth: {},
    },
  };
}
