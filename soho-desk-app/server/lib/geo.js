/**
 * 国家展示名：待办摘要 / 搜索结果里显示 China（中国）这种形式。
 *
 * 与 web/src/utils/geo.js 的国家字典同一口径；这里只服务后端拼出来的展示文本，
 * 存储的 country 仍是英文简称（langByCountry 猜语种、PDF 拼地址都依赖它）。
 */
const COUNTRY_ZH = {
  USA: '美国', Canada: '加拿大', Mexico: '墨西哥', Brazil: '巴西', Argentina: '阿根廷',
  Chile: '智利', Colombia: '哥伦比亚', Peru: '秘鲁', UK: '英国', Germany: '德国',
  France: '法国', Netherlands: '荷兰', Italy: '意大利', Spain: '西班牙', Portugal: '葡萄牙',
  Belgium: '比利时', Switzerland: '瑞士', Austria: '奥地利', Poland: '波兰', Czech: '捷克',
  Hungary: '匈牙利', Romania: '罗马尼亚', Sweden: '瑞典', Denmark: '丹麦', Norway: '挪威',
  Finland: '芬兰', Greece: '希腊', Ireland: '爱尔兰', Russia: '俄罗斯', Ukraine: '乌克兰',
  Turkey: '土耳其', UAE: '阿联酋', 'Saudi Arabia': '沙特', Qatar: '卡塔尔', Israel: '以色列',
  Egypt: '埃及', 'South Africa': '南非', Nigeria: '尼日利亚', Kenya: '肯尼亚', Morocco: '摩洛哥',
  India: '印度', Pakistan: '巴基斯坦', Bangladesh: '孟加拉国', 'Sri Lanka': '斯里兰卡',
  Vietnam: '越南', Thailand: '泰国', Indonesia: '印尼', Malaysia: '马来西亚', Singapore: '新加坡',
  Philippines: '菲律宾', Japan: '日本', 'South Korea': '韩国', Australia: '澳大利亚',
  'New Zealand': '新西兰', China: '中国',
};

/** 展示格式：China（中国）；未收录的值原样返回 */
export function countryLabel(value) {
  if (!value) return '';
  const zh = COUNTRY_ZH[value];
  return zh ? `${value}（${zh}）` : value;
}
