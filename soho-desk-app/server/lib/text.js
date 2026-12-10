/** 模板问候用对方的名，不用全名（Hi Michael 而不是 Hi Michael Braun） */

export function firstNameOf(name) {
  const s = String(name || '').trim();
  if (!s) return 'there';
  if (/[\u4e00-\u9fa5]/.test(s)) return s;
  const w = s.replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(Boolean);
  return w[0] || s;
}
