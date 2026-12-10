/** 文本处理：模板占位符渲染、取对方的名做称呼 */

/** 模板占位符渲染：{{1}} 用实际值替换，空值保留占位便于发现漏填 */
export function renderTemplate(body, params = []) {
  return String(body || '').replace(/\{\{\s*(\d+)\s*\}\}/g, (_, i) => {
    const v = params[Number(i) - 1];
    return v == null || v === '' ? `{{${i}}}` : String(v);
  });
}

/** 取对方的名做称呼：Michael Braun → Michael；中文名原样返回 */
export function firstNameOf(name) {
  const s = String(name || '').trim();
  if (!s) return '';
  if (/[\u4e00-\u9fa5]/.test(s)) return s;
  const w = s.replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(Boolean);
  return w[0] || s;
}
