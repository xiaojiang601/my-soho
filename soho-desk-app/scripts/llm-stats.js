#!/usr/bin/env node
/**
 * 查看某天的模型调用次数与功能分布。
 *
 * 用法：
 *   node scripts/llm-stats.js                # 今天
 *   node scripts/llm-stats.js 2026-12-17     # 指定日期
 *   node scripts/llm-stats.js 2026-12-17 -d  # 附逐条调用明细
 *
 * 日志来源：server/services/llmLog.js 按天写入 data/logs/llm-<日期>.jsonl
 */
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const LOG_DIR = path.join(DATA_DIR, 'logs');
const args = process.argv.slice(2);
const detail = args.includes('-d') || args.includes('--detail');
const dayArg = args.find((a) => /^\d{4}-\d{2}-\d{2}$/.test(a));
const now = new Date();
const localToday = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
const day = dayArg || localToday;

const file = path.join(LOG_DIR, `llm-${day}.jsonl`);
if (!fs.existsSync(file)) {
  console.log(`没有 ${day} 的模型调用日志（${path.relative(process.cwd(), file)}）`);
  process.exit(0);
}

const rows = fs.readFileSync(file, 'utf8')
  .split('\n')
  .filter(Boolean)
  .map((line) => {
    try { return JSON.parse(line); } catch { return null; }
  })
  .filter(Boolean);

const pad = (v, n) => String(v).padEnd(n);
const padL = (v, n) => String(v).padStart(n);

function group(keyOf) {
  const map = new Map();
  for (const r of rows) {
    const k = keyOf(r) || '(未知)';
    if (!map.has(k)) map.set(k, { n: 0, ok: 0, fail: 0, tokens: 0, ms: 0 });
    const g = map.get(k);
    g.n += 1;
    g.ok += r.ok ? 1 : 0;
    g.fail += r.ok ? 0 : 1;
    g.tokens += Number(r.totalTokens) || 0;
    g.ms += Number(r.latencyMs) || 0;
  }
  return [...map.entries()].sort((a, b) => b[1].n - a[1].n);
}

const okCount = rows.filter((r) => r.ok).length;
const totalTokens = rows.reduce((s, r) => s + (Number(r.totalTokens) || 0), 0);
console.log(`\n${day} 模型调用：共 ${rows.length} 次（成功 ${okCount} / 失败 ${rows.length - okCount}），tokens ${totalTokens}`);

console.log('\n按功能：');
console.log(`${pad('功能', 26)}${padL('次数', 6)}${padL('成功', 6)}${padL('失败', 6)}${padL('tokens', 10)}${padL('平均耗时', 10)}`);
for (const [k, g] of group((r) => r.feature)) {
  console.log(`${pad(k, 26)}${padL(g.n, 6)}${padL(g.ok, 6)}${padL(g.fail, 6)}${padL(g.tokens, 10)}${padL(Math.round(g.ms / g.n) + 'ms', 10)}`);
}

console.log('\n按模型：');
for (const [k, g] of group((r) => `${r.provider || '?'}/${r.model || '?'}`)) {
  console.log(`${pad(k, 40)}${padL(g.n, 6)} 次  ${padL(g.tokens, 10)} tokens`);
}

if (detail) {
  console.log('\n明细（按时间）：');
  for (const r of [...rows].sort((a, b) => String(a.ts).localeCompare(String(b.ts)))) {
    const t = String(r.ts).replace('T', ' ').slice(0, 19);
    const tokens = r.totalTokens ? ` ${r.totalTokens}tok` : '';
    const err = r.error ? ` | ${r.error}` : '';
    console.log(`${t}  ${pad(r.feature, 24)} ${r.ok ? 'OK  ' : 'FAIL'} ${padL(r.latencyMs, 5)}ms ${r.provider}/${r.model}${tokens}${err}`);
  }
}
console.log('');
