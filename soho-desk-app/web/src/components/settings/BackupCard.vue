<script setup>
/** 备份与数据：导出/导入 JSON、恢复示例、清空 */
import { ref } from 'vue';
import { store, loadState, loadDashboard, loadInbox } from '../../stores/app.js';
import { toast, confirmDanger } from '../../utils/dialog.js';
import { importBackup as uploadBackup, resetData } from '../../api/settings.js';

const importFile = ref(null);

async function importBackup(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  const text = await file.text();
  try {
    const data = JSON.parse(text);
    const r = await uploadBackup(data);
    await Promise.all([loadState(), loadDashboard(), loadInbox()]);
    toast(`导入成功：${r.customers} 客户 / ${r.pis} PI`, 'ok');
  } catch (err) { toast('导入失败：' + err.message, 'error'); }
  e.target.value = '';
}

async function reset(mode) {
  const label = mode === 'seed' ? '恢复示例数据（会覆盖现有数据）' : '清空全部数据（客户 / PI / 报价 / 会话）';
  if (!(await confirmDanger(label, { detail: '此操作不可撤销，建议先导出备份。' }))) return;
  try {
    await resetData(mode);
    await Promise.all([loadState(), loadDashboard(), loadInbox()]);
    toast(mode === 'seed' ? '已恢复示例数据' : '已清空', 'ok');
  } catch (e) { toast(e.message, 'error'); }
}
</script>

<template>
  <div class="card">
    <div class="hd"><h3>备份与数据</h3><span class="hint">{{ store.state.env.dbPath }}</span></div>
    <div class="bd">
      <div class="note" style="margin-bottom:12px">
        数据在服务端文件里，重装浏览器不影响。仍然建议每周导出一次 JSON：
        <b>{{ store.state.customers.length }}</b> 客户 · <b>{{ store.state.pis.length }}</b> PI · <b>{{ store.state.quotes.length }}</b> 报价 ·
        <b>{{ store.inbox.length }}</b> 会话。
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <el-button tag="a" href="/api/backup" download>导出备份</el-button>
        <el-button tag="label" style="margin:0">
          导入备份
          <input ref="importFile" type="file" accept="application/json" style="display:none" @change="importBackup">
        </el-button>
        <el-button @click="reset('seed')">恢复示例数据</el-button>
        <el-button type="danger" plain @click="reset('empty')">清空全部数据</el-button>
      </div>
      <div class="hr"></div>
      <div class="tiny">
        运行环境：Node {{ store.state.env.node }} · 端口 {{ store.state.env.port }} ·
        实时推送：{{ store.sseConnected ? '已连接（SSE）' : '未连接' }}
      </div>
    </div>
  </div>
</template>
