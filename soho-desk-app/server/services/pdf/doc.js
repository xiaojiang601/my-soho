/**
 * 单据 PDF 的公共外壳：转义、金额、base CSS。
 * 版式细节（表格、抬头、条款）各自在 pi.js / quotation.js 里，避免互相牵连。
 */

const SYM = { CNY: '¥', USD: '$', EUR: '€', GBP: '£', JPY: '¥', AUD: 'A$', CAD: 'C$', HKD: 'HK$' };

/** 拼进 HTML 的文本一律转义 */
export const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

/** 金额展示与前端 utils/format.js 的 money() 保持同一规则 */
export const money = (amt, cur) => (SYM[cur] || '') + (Number(amt) || 0).toLocaleString('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** 空值统一显示为破折号，避免单据上出现空白 */
export const or = (v, fallback = '—') => (String(v == null ? '' : v).trim() ? v : fallback);

const BASE_CSS = `
@page{size:A4;margin:14mm}
*{box-sizing:border-box}
html,body{margin:0;padding:0;background:#fff}
body{
  color:#14202c;
  font:12px/1.6 -apple-system,BlinkMacSystemFont,"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans CJK SC","Helvetica Neue",Arial,sans-serif;
  -webkit-print-color-adjust:exact;
  print-color-adjust:exact;
}
h1{font-size:19px;letter-spacing:.6px;margin:0 0 8px;font-weight:700}
/* 顶部品牌条：logo 靠起始边，单据标题靠结束边（RTL 下自动反过来） */
.doc-top{display:flex;justify-content:space-between;align-items:flex-start;gap:20px;margin-bottom:10px}
.doc-top h1{margin:0;text-align:end;line-height:1.25}
.doc-logo{height:52px;width:auto;max-width:58mm;display:block;flex:0 0 auto}
table{width:100%;border-collapse:collapse}
th,td{border:1px solid #ccd4dd;padding:6px 8px;vertical-align:top;font-size:11.5px}
th{background:#f4f6f8;font-size:10.5px;font-weight:600;color:#3b4652;text-align:start;white-space:nowrap}
tr{break-inside:avoid}
.right{text-align:end;white-space:nowrap}
.tiny{font-size:11px;color:#6b7684}
.miss{color:#b06a05}
.muted{color:#3b4652}
/* 屏幕上当预览页用时，摆成一张 A4 比例的纸；打印时由 @page 接管，不叠加留白 */
@media screen{
  html{background:#eef1f5}
  body{max-width:794px;margin:0 auto;background:#fff;padding:14mm;min-height:100vh;box-shadow:0 3px 18px rgba(20,32,44,.10)}
}
`;

/**
 * 包成一份完整 HTML（Chrome 直接渲染，不加载任何外部资源）。
 * dir=rtl 时整页从右往左排，阿拉伯语单据需要。
 */
export function htmlDoc({ title, dir = 'ltr', css = '', body }) {
  return `<!doctype html>
<html dir="${dir === 'rtl' ? 'rtl' : 'ltr'}">
<head>
<meta charset="utf-8">
<title>${esc(title)}</title>
<style>${BASE_CSS}${css}</style>
</head>
<body>
${body}
</body>
</html>`;
}
