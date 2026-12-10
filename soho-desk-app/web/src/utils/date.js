/** 日期与时间：纯函数，输入输出都用本地时区的 YYYY-MM-DD / HH:mm */

export const pad = (n) => String(n).padStart(2, '0');

/** 今天（本地时区）的 YYYY-MM-DD */
export const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** 在 iso 日期上加 n 天，返回 YYYY-MM-DD */
export const addDays = (iso, n) => {
  const d = new Date((iso || todayStr()) + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** 当前本地日期时间 YYYY-MM-DD HH:mm:ss（报价日等需要精确到秒的字段） */
export const nowStamp = () => {
  const d = new Date();
  return `${todayStr()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

/** b - a 的天数差（正数表示 b 在 a 之后）；兼容带时分秒的值，一律按日期部分算 */
export const diffDays = (a, b) => {
  const day = (s) => String(s || todayStr()).slice(0, 10) + 'T00:00:00';
  return Math.round((new Date(day(b)) - new Date(day(a))) / 86400000);
};

const utcMs = () => {
  const now = new Date();
  return now.getTime() + now.getTimezoneOffset() * 60000;
};

/** 目标时区（UTC+tz）的当地时刻 HH:mm */
export const localClock = (tz) => {
  const d = new Date(utcMs() + (Number(tz) || 0) * 3600000);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** 目标时区的小时数（含分钟小数），用于判断是否在联络窗口内 */
export const localHour = (tz) => {
  const d = new Date(utcMs() + (Number(tz) || 0) * 3600000);
  return d.getHours() + d.getMinutes() / 60;
};

/** 对方当地 9:30 对应的北京时间 */
export const bestSendBJ = (tz) => {
  const h = (9.5 - (Number(tz) || 0) + 8 + 24) % 24;
  let hh = Math.floor(h), mm = Math.round((h - hh) * 60);
  if (mm === 60) { mm = 0; hh = (hh + 1) % 24; }
  return `${pad(hh)}:${pad(mm)}`;
};

/** 是否处于对方当地的黄金联络窗口 09:00–11:30 */
export const inContactWindow = (tz) => {
  const h = localHour(tz);
  return h >= 9 && h < 11.5;
};

/** ISO 时间戳 → 相对时间（今天只显示 HH:mm，昨天 / N 天前 / MM-DD） */
export const fmtTime = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  const t = todayStr();
  const day = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (day === t) return hm;
  const diff = diffDays(day, t);
  if (diff === 1) return '昨天 ' + hm;
  if (diff < 7) return diff + ' 天前';
  return `${day.slice(5)} ${hm}`;
};
