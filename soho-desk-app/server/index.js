/** 启动入口：初始化数据结构 → 装配应用 → 监听端口 */

import { createApp } from './app.js';
import { PORT, HOST, IS_PROD } from './config.js';
import { db, store } from './db/index.js';
import { ensureAuth } from './auth/password.js';
import { ensureLlm, isConfigured } from './services/llm.js';
import { waConfigured } from './channels/whatsapp.js';
import { fbConfigured } from './channels/messenger.js';

// 启动时保证鉴权结构与 LLM 配置存在（并迁移旧版单一 translate.llm）
ensureAuth(db().settings);
ensureLlm(db().settings);
store.save();

const app = createApp();

app.listen(PORT, HOST, () => {
  const L = ensureLlm(db().settings);
  const chosen = L.providers.find((p) => p.id === L.active);
  const ready = L.providers.filter(isConfigured);
  const ch = db().settings.channels || {};
  const shownHost = HOST === '0.0.0.0' ? '127.0.0.1' : HOST;
  console.log(`\n  SOHO 外贸工作台已启动  →  http://${shownHost}:${PORT}`);
  console.log(`  监听地址              →  ${HOST}${HOST === '0.0.0.0' ? '（所有网卡，Webhook 可从外部回调）' : '（仅本机）'}`);
  console.log(`  Webhook 路径          →  /webhooks/whatsapp  /webhooks/messenger`);
  const info = store.info();
  console.log(`  数据存储              →  SQLite（${info.file.replace(process.cwd() + '/', '')}，${info.counts.customers} 客户 / ${info.counts.pis} PI / ${info.counts.messages} 消息）`);
  console.log(`  LLM 供应商            →  ${ready.length ? ready.map((p) => p.label).join(' / ') : '未配置 Key'}`);
  console.log(`  当前使用              →  ${chosen ? chosen.label + (isConfigured(chosen) ? '' : '（未配 Key）') : '未选择'}`);
  console.log(`  降级                  →  ${L.failover ? '开启（失败自动换下一个）' : '关闭（选定即用，失败直接报错）'}`);
  console.log(`  渠道                  →  WhatsApp ${waConfigured(ch.whatsapp) ? '已配置' : '未配置'} / Messenger ${fbConfigured(ch.messenger) ? '已配置' : '未配置'}`);
  console.log(`  消息验签              →  ${IS_PROD ? '强制（App Secret 未配则拒收）' : '开发模式（未配 App Secret 时跳过并告警）'}\n`);
});
