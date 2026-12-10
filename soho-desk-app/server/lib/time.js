/** 日期与时间：数据库里存 UTC ISO，展示时转服务器本地时刻 */

export const pad2 = (n) => String(n).padStart(2, '0');

/** 本地日期 YYYY-MM-DD */
export const today = (d = new Date()) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

/** 本地月份 YYYY-MM */
export const monthOf = (d = new Date()) => today(d).slice(0, 7);

/** 本地日期时间 YYYY-MM-DD HH:mm:ss（报价日等需要精确到秒的字段） */
export const nowStamp = (d = new Date()) =>
  `${today(d)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;

export const tsDay = (s) => String(s || '').slice(0, 10);
export const tsTime = (s) => (String(s || '').includes('T') ? String(s).slice(11, 16) : '');

/** ISO(UTC) → 服务器本地日期时间，便于轨迹上显示人能看懂的本地时刻 */
export function locParts(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { date: tsDay(iso), time: '' };
  return {
    date: `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`,
    time: `${pad2(d.getHours())}:${pad2(d.getMinutes())}`,
  };
}

/** 两个日期之间的天数差；兼容带时分秒的值，一律按日期部分算 */
export const diffDays = (a, b) => {
  const day = (s) => String(s || today()).slice(0, 10) + 'T00:00:00';
  return Math.round((new Date(day(b)) - new Date(day(a))) / 86400000);
};

/** YYYY-MM-DD 加 n 天（报价有效期推算用） */
export function addDays(iso, n) {
  const d = new Date(String(iso || today()).slice(0, 10) + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return '';
  d.setDate(d.getDate() + (Number(n) || 0));
  return today(d);
}
