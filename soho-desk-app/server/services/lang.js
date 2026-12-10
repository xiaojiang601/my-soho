/**
 * 语言识别：先按书写系统（脚本）做本地判定，覆盖不需要模型就能确定的语种；
 * 拉丁字母的语种（en/es/fr/de/pt/it/nl/tr/id/vi/pl）无法靠脚本区分，
 * 交给翻译时那一次 LLM 调用一并返回，避免多花一次请求。
 */

const SCRIPT_RULES = [
  [/[\u3040-\u30ff\u31f0-\u31ff]/, 'ja'], // 假名优先：日文里也有汉字，必须先于 zh 判断
  [/[\uac00-\ud7af\u1100-\u11ff\u3130-\u318f]/, 'ko'],
  [/[\u4e00-\u9fa5]/, 'zh'],
  [/[\u0600-\u06ff\u0750-\u077f]/, 'ar'],
  [/[\u0590-\u05ff]/, 'he'],
  [/[\u0400-\u04ff]/, 'ru'],
  [/[\u0e00-\u0e7f]/, 'th'],
  [/[\u0900-\u097f]/, 'hi'],
  [/[\u0370-\u03ff]/, 'el'],
  [/[\u0f00-\u0fff]/, 'bo'],
  [/[\u10a0-\u10ff]/, 'ka'],
];

export const LANG_LABELS = {
  zh: '中文', en: 'English', es: 'Español', fr: 'Français', de: 'Deutsch',
  pt: 'Português', it: 'Italiano', nl: 'Nederlands', ru: 'Русский', ar: 'العربية',
  ja: '日本語', ko: '한국어', tr: 'Türkçe', pl: 'Polski', vi: 'Tiếng Việt',
  id: 'Bahasa Indonesia', th: 'ไทย', hi: 'हिन्दी', he: 'עברית', el: 'Ελληνικά',
  sv: 'Svenska', da: 'Dansk', cs: 'Čeština', ro: 'Română', hu: 'Magyar',
  uk: 'Українська', fa: 'فارسی', ms: 'Bahasa Melayu', tl: 'Filipino',
};

/** 拉丁字母语种：没有脚本特征，只能等模型判定；这里给个保守兜底 */
export const LATIN_LANGS = ['en', 'es', 'fr', 'de', 'pt', 'it', 'nl', 'tr', 'pl', 'vi', 'id', 'ms', 'sv', 'da', 'cs', 'ro', 'hu', 'tl'];

/**
 * 国家 → 商务沟通常用语种。只在对 inbound 消息里没抓到语种时兜底用：
 * 印度/新加坡/菲律宾等英语商务圈仍按 en，摩洛哥等按 fr，巴西唯一按 pt。
 */
const COUNTRY_LANG = {
  germany: 'de', deutschland: 'de', austria: 'de', switzerland: 'de',
  usa: 'en', 'united states': 'en', us: 'en', uk: 'en', 'united kingdom': 'en', england: 'en',
  australia: 'en', canada: 'en', 'new zealand': 'en', india: 'en', singapore: 'en', philippines: 'en',
  ireland: 'en', malaysia: 'ms', nigeria: 'en', kenya: 'en', 'south africa': 'en',
  brazil: 'pt', brasil: 'pt', portugal: 'pt',
  mexico: 'es', spain: 'es', españa: 'es', argentina: 'es', chile: 'es', colombia: 'es',
  peru: 'es', venezuela: 'es', ecuador: 'es', uruguay: 'es', paraguay: 'es', bolivia: 'es',
  'dominican republic': 'es', guatemala: 'es', panama: 'es', 'costa rica': 'es',
  france: 'fr', belgium: 'fr', morocco: 'fr', senegal: 'fr', 'ivory coast': 'fr', cameroon: 'fr',
  italy: 'it', netherlands: 'nl', holland: 'nl', poland: 'pl', russia: 'ru', ukraine: 'uk',
  turkey: 'tr', türkiye: 'tr', japan: 'ja', 'south korea': 'ko', korea: 'ko', vietnam: 'vi',
  thailand: 'th', indonesia: 'id', czech: 'cs', 'czech republic': 'cs', romania: 'ro',
  hungary: 'hu', sweden: 'sv', denmark: 'da', greece: 'el', israel: 'he',
  'saudi arabia': 'ar', uae: 'ar', 'united arab emirates': 'ar', egypt: 'ar', qatar: 'ar',
  kuwait: 'ar', oman: 'ar', bahrain: 'ar', jordan: 'ar', iraq: 'ar', algeria: 'ar',
  iran: 'fa', pakistan: 'en', bangladesh: 'en', 'sri lanka': 'en', nepal: 'en',
};

/** 按国家名猜对方语种，猜不到返回 '' */
export function langByCountry(country) {
  const key = String(country || '').trim().toLowerCase();
  if (!key) return '';
  if (COUNTRY_LANG[key]) return COUNTRY_LANG[key];
  for (const [k, v] of Object.entries(COUNTRY_LANG)) {
    if (key.includes(k) || k.includes(key)) return v;
  }
  return '';
}

/** 只用书写系统就能确定的语种，识别不出来返回 '' */
export function detectByScript(text) {
  const s = String(text || '');
  if (!s.trim()) return '';
  for (const [re, code] of SCRIPT_RULES) if (re.test(s)) return code;
  return '';
}

export function langLabel(code) {
  if (!code) return '';
  return LANG_LABELS[String(code).toLowerCase()] || String(code).toUpperCase();
}

/** 判断一段文本是否已经就是目标语言（避免把中文再翻成中文） */
export function alreadyIn(text, target) {
  if (!target) return false;
  const hit = detectByScript(text);
  if (hit) return hit === target;
  // 纯拉丁字母：只有目标是 en 且没有任何非 ASCII 字母时才认为已经是英文
  if (target === 'en' && !/[^\x00-\x7f]/.test(text)) return true;
  return false;
}
