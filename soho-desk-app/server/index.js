/** 启动入口：初始化数据结构 → 装配应用 → 监听端口 */

import { createApp } from './app.js';
import { PORT } from './config.js';
import { db, store } from './db/index.js';
import { ensureAuth } from './auth/password.js';
import { ensureLlm, isConfigured } from './services/llm.js';

// 启动时保证鉴权结构与 LLM 配置存在（并迁移旧版单一 translate.llm）
ensureAuth(db().settings);
ensureLlm(db().settings);
store.save();

const app = createApp();

app.listen(PORT, '127.0.0.1', () => {
  const L = ensureLlm(db().settings);
  const chosen = L.providers.find((p) => p.id === L.active);
  const ready = L.providers.filter(isConfigured);
  console.log(`\n  SOHO 外贸工作台已启动  →  http://127.0.0.1:${PORT}`);
  console.log(`  Webhook 路径          →  /webhooks/whatsapp  /webhooks/messenger`);
  const info = store.info();
  console.log(`  数据存储              →  SQLite（${info.file.replace(process.cwd() + '/', '')}，${info.counts.customers} 客户 / ${info.counts.pis} PI / ${info.counts.messages} 消息）`);
  console.log(`  LLM 供应商            →  ${ready.length ? ready.map((p) => p.label).join(' / ') : '未配置 Key'}`);
  console.log(`  当前使用              →  ${chosen ? chosen.label + (isConfigured(chosen) ? '' : '（未配 Key）') : '未选择'}`);
  console.log(`  降级                  →  ${L.failover ? '开启（失败自动换下一个）' : '关闭（选定即用，失败直接报错）'}\n`);
});
