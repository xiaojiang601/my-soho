/**
 * 全局常量：货币、阶段、订单状态、贸易术语、时区、渠道、语种名。
 * 只放不会随请求变化、也不依赖运行时状态的枚举值。
 */

export const SYM = { CNY: '¥', USD: '$', EUR: '€', GBP: '£', JPY: '¥', AUD: 'A$', CAD: 'C$', HKD: 'HK$' };

/** 币种中文名：汇率表 / 选择器里跟在代码后面，避免 ¥ 同时指人民币和日元 */
export const CUR_ZH = {
  CNY: '人民币', USD: '美元', EUR: '欧元', GBP: '英镑',
  JPY: '日元', AUD: '澳元', CAD: '加元', HKD: '港币',
};

export const CURS = ['USD', 'EUR', 'GBP', 'JPY', 'AUD', 'CAD', 'HKD', 'CNY'];

export const STAGES = ['意向', '跟进中', '已成交', '已流失'];

export const ORDERS = ['待确认', '生产中', '待发货', '已完成'];

export const INCOTERMS = ['FOB', 'CIF', 'CFR', 'EXW', 'DDP', 'FCA'];

export const TZ_LIST = [
  [-8, 'UTC-8 洛杉矶'], [-7, 'UTC-7 丹佛'], [-6, 'UTC-6 芝加哥 / 墨西哥城'], [-5, 'UTC-5 纽约 / 多伦多'],
  [-4, 'UTC-4 圣地亚哥 / 哈利法克斯'], [-3, 'UTC-3 圣保罗 / 布宜诺斯艾利斯'], [0, 'UTC+0 伦敦 / 里斯本'],
  [1, 'UTC+1 柏林 / 巴黎 / 罗马'], [2, 'UTC+2 开罗 / 约翰内斯堡'], [3, 'UTC+3 利雅得 / 伊斯坦布尔 / 莫斯科'],
  [4, 'UTC+4 迪拜 / 马斯喀特'], [5, 'UTC+5 卡拉奇'], [5.5, 'UTC+5:30 孟买 / 新德里'],
  [7, 'UTC+7 曼谷 / 雅加达 / 河内'], [8, 'UTC+8 北京 / 新加坡'], [9, 'UTC+9 东京 / 首尔'],
  [10, 'UTC+10 悉尼 / 墨尔本'], [12, 'UTC+12 奥克兰'],
];

/** 渠道显示信息（与服务端 channels/*.js 的 channel 值对应） */
export const CHANNEL_META = {
  waweb: { label: 'WhatsApp 扫码', cls: 'ch-wa', short: '扫码' },
  whatsapp: { label: 'WhatsApp', cls: 'ch-wa', short: 'WA' },
  messenger: { label: 'Messenger', cls: 'ch-fb', short: 'FB' },
  manual: { label: '手工', cls: 'ch-manual', short: '手工' },
};

/** 语种显示名（与服务端 services/lang.js 保持一致） */
export const LANG_LABELS = {
  zh: '中文', en: 'English', es: 'Español', fr: 'Français', de: 'Deutsch',
  pt: 'Português', it: 'Italiano', nl: 'Nederlands', ru: 'Русский', ar: 'العربية',
  ja: '日本語', ko: '한국어', tr: 'Türkçe', pl: 'Polski', vi: 'Tiếng Việt',
  id: 'Bahasa Indonesia', th: 'ไทย', hi: 'हिन्दी', he: 'עברית', el: 'Ελληνικά',
  sv: 'Svenska', da: 'Dansk', cs: 'Čeština', ro: 'Română', hu: 'Magyar',
  uk: 'Українська', fa: 'فارسی', ms: 'Bahasa Melayu', tl: 'Filipino',
  unknown: '未知',
};

/** 语种的中文名：选择器里跟在本地语名后面，避免只看到 Español / Čeština 认不出来 */
export const LANG_ZH = {
  zh: '中文', en: '英语', es: '西班牙语', fr: '法语', de: '德语',
  pt: '葡萄牙语', it: '意大利语', nl: '荷兰语', ru: '俄语', ar: '阿拉伯语',
  ja: '日语', ko: '韩语', tr: '土耳其语', pl: '波兰语', vi: '越南语',
  id: '印尼语', th: '泰语', hi: '印地语', he: '希伯来语', el: '希腊语',
  sv: '瑞典语', da: '丹麦语', cs: '捷克语', ro: '罗马尼亚语', hu: '匈牙利语',
  uk: '乌克兰语', fa: '波斯语', ms: '马来语', tl: '菲律宾语',
  unknown: '未知',
};

/** 语种选择器的展示顺序（其余语种排在后面） */
export const LANG_ORDER = [
  'zh', 'en', 'es', 'pt', 'fr', 'de', 'it', 'nl', 'ru', 'ar', 'tr', 'ja', 'ko',
  'vi', 'th', 'id', 'ms', 'hi', 'pl', 'uk', 'cs', 'ro', 'hu', 'sv', 'da', 'el', 'he', 'fa', 'tl',
];

/** 表格分页可选每页条数 */
export const PAGE_SIZES = [10, 20, 50, 100];

/**
 * WhatsApp 模板语种（[语言码, 本地名, 中文名]）。
 * 模板消息的 language.code 必须是 Meta 后台为该模板审核通过的版本，选错报 132001。
 * 两位语种（pt / es / zh）在这个表里各有带地区的默认项，供「跟随客户语种」映射。
 */
export const WA_LANGS = [
  ['en_US', 'English (US)', '英语（美国）'],
  ['en_GB', 'English (UK)', '英语（英国）'],
  ['zh_CN', '简体中文', ''],
  ['zh_TW', '繁體中文', ''],
  ['zh_HK', '繁體中文（香港）', ''],
  ['pt_BR', 'Português (BR)', '葡萄牙语（巴西）'],
  ['pt_PT', 'Português (PT)', '葡萄牙语（葡萄牙）'],
  ['es_ES', 'Español (ES)', '西班牙语（西班牙）'],
  ['es_MX', 'Español (MX)', '西班牙语（墨西哥）'],
  ['es_AR', 'Español (AR)', '西班牙语（阿根廷）'],
  ['fr', 'Français', '法语'],
  ['de', 'Deutsch', '德语'],
  ['it', 'Italiano', '意大利语'],
  ['nl', 'Nederlands', '荷兰语'],
  ['ru', 'Русский', '俄语'],
  ['ar', 'العربية', '阿拉伯语'],
  ['tr', 'Türkçe', '土耳其语'],
  ['ja', '日本語', '日语'],
  ['ko', '한국어', '韩语'],
  ['vi', 'Tiếng Việt', '越南语'],
  ['th', 'ไทย', '泰语'],
  ['id', 'Bahasa Indonesia', '印尼语'],
  ['ms', 'Bahasa Melayu', '马来语'],
  ['hi', 'हिन्दी', '印地语'],
  ['bn', 'বাংলা', '孟加拉语'],
  ['ur', 'اردو', '乌尔都语'],
  ['fa', 'فارسی', '波斯语'],
  ['he', 'עברית', '希伯来语'],
  ['el', 'Ελληνικά', '希腊语'],
  ['pl', 'Polski', '波兰语'],
  ['uk', 'Українська', '乌克兰语'],
  ['cs', 'Čeština', '捷克语'],
  ['sk', 'Slovenčina', '斯洛伐克语'],
  ['ro', 'Română', '罗马尼亚语'],
  ['hu', 'Magyar', '匈牙利语'],
  ['bg', 'Български', '保加利亚语'],
  ['hr', 'Hrvatski', '克罗地亚语'],
  ['sr', 'Српски', '塞尔维亚语'],
  ['sl', 'Slovenščina', '斯洛文尼亚语'],
  ['sv', 'Svenska', '瑞典语'],
  ['da', 'Dansk', '丹麦语'],
  ['nb', 'Norsk Bokmål', '挪威语'],
  ['fi', 'Suomi', '芬兰语'],
  ['et', 'Eesti', '爱沙尼亚语'],
  ['lv', 'Latviešu', '拉脱维亚语'],
  ['lt', 'Lietuvių', '立陶宛语'],
  ['ca', 'Català', '加泰罗尼亚语'],
  ['sw', 'Kiswahili', '斯瓦希里语'],
];
