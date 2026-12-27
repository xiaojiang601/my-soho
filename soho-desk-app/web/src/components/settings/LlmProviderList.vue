<script setup>
/**
 * LLM 供应商池：翻译与 AI 邮件共用。
 * 语义是「选定即用」——选哪家用哪家，失败直接报错；只有勾了自动降级才按顺序换下一家。
 */
import { computed, ref } from 'vue';
import { store, loadState } from '../../stores/app.js';
import { toast, confirmDelete } from '../../utils/dialog.js';
import { updateSettings, testLlmProvider } from '../../api/settings.js';

const s = computed(() => store.state.settings);

const llmActive = ref(s.value.llm.active);
const llmFailover = ref(s.value.llm.failover);
const llmRows = ref((s.value.llm.providers || []).map((p) => ({ ...p, keyInput: '' })));
const llmTests = ref({});
const addOpen = ref(false);
const addId = ref('custom');
const addBase = ref('');
const addModel = ref('');

function syncLlm() {
  const src = s.value.llm || { active: '', providers: [] };
  llmActive.value = src.active;
  llmFailover.value = src.failover;
  llmRows.value = (src.providers || []).map((p) => ({ ...p, keyInput: '' }));
  llmTests.value = {};
}

/** Base URL 规整：去掉尾部 /chat/completions 与多余斜杠，避免接口地址被拼两遍 */
function cleanBaseUrl(u) {
  return String(u || '').trim().replace(/\/+$/, '').replace(/\/chat\/completions$/i, '').replace(/\/+$/, '');
}

async function saveLlm(silent) {
  const providers = llmRows.value.map((r) => {
    const o = { id: r.id, label: r.label, baseUrl: cleanBaseUrl(r.baseUrl), model: r.model, enabled: r.enabled };
    if (r.keyInput) o.apiKey = r.keyInput;
    return o;
  });
  try {
    await updateSettings({ llm: { active: llmActive.value, failover: llmFailover.value, providers } });
    await loadState();
    syncLlm();
    if (!silent) toast('模型配置已保存', 'ok');
    return true;
  } catch (e) { toast(e.message, 'error'); return false; }
}

/** 选中即生效：不再需要另外点保存，避免"界面选了 A、实际跑 B" */
async function pickLlm(row) {
  if (!row.enabled) return;
  llmActive.value = row.id;
  const okSaved = await saveLlm(true);
  if (okSaved) toast(`现在只用「${row.label}」，失败会直接报错，不会自动换成别的模型`, 'ok');
}

async function testLlm(row) {
  llmTests.value = { ...llmTests.value, [row.id]: { pending: true } };
  // 测试前先把当前页面上的改动（Base URL / 模型 / Key）保存下来，
  // 否则改了地址直接点测试，测的还是数据库里的旧配置
  const okSaved = await saveLlm(true);
  if (!okSaved) {
    llmTests.value = { ...llmTests.value, [row.id]: { ok: false, reason: '配置保存失败，未执行测试' } };
    return;
  }
  try {
    const r = await testLlmProvider(row.id);
    llmTests.value = { ...llmTests.value, [row.id]: r };
  } catch (e) {
    llmTests.value = { ...llmTests.value, [row.id]: { ok: false, reason: e.message } };
  }
}

async function clearLlmKey(row) {
  if (!(await confirmDelete(`清除「${row.label}」的 API Key？`, { confirmText: '清除' }))) return;
  try {
    await updateSettings({ llm: { providers: [{ id: row.id, apiKey: '' }] } });
    await loadState(); syncLlm(); toast('已清除', 'ok');
  } catch (e) { toast(e.message, 'error'); }
}

function addLlm() {
  const preset = (s.value.llm.presets || []).find((p) => p.id === addId.value) || { id: addId.value, label: '自定义端点', baseUrl: '', model: '' };
  const id = addId.value === 'custom' ? 'custom-' + Date.now().toString(36).slice(-4) : addId.value;
  if (llmRows.value.some((r) => r.id === id)) { toast('该供应商已在列表中', 'error'); return; }
  llmRows.value.push({
    id, label: preset.label, baseUrl: addBase.value || preset.baseUrl, model: addModel.value || preset.model,
    enabled: true, hasKey: false, configured: false, keyInput: '',
  });
  addOpen.value = false; addBase.value = ''; addModel.value = '';
}

async function removeLlm(row) {
  if (!(await confirmDelete(`移除「${row.label}」？`, { detail: '已保存的 API Key 会一并删除。', confirmText: '移除' }))) return;
  llmRows.value = llmRows.value.filter((r) => r.id !== row.id);
  if (llmActive.value === row.id) llmActive.value = llmRows.value[0]?.id || '';
  saveLlm();
}
</script>

<template>
  <div class="llm-wrap">
    <div class="sec-t">LLM 供应商 <span class="tiny" style="font-weight:400">翻译、AI 邮件都走这里；选中哪一家就只用哪一家</span></div>

    <div v-for="row in llmRows" :key="row.id" class="llm-card" :class="{ off: !row.enabled, 'is-main': row.id === llmActive }">
      <div class="llm-hd">
        <el-radio v-model="llmActive" :value="row.id" :disabled="!row.enabled" class="llm-pick" @change="pickLlm(row)">{{ row.label }}</el-radio>
        <el-tag type="success" v-if="row.id === llmActive">当前使用</el-tag>
        <el-tag type="info" v-if="row.configured">已配置</el-tag>
        <el-tag type="warning" class="b-mock" v-else>缺 Key</el-tag>
        <span class="sp" style="flex:1"></span>
        <el-checkbox v-model="row.enabled" class="tiny">启用</el-checkbox>
        <el-button size="small" :disabled="llmTests[row.id]?.pending" @click="testLlm(row)">
          {{ llmTests[row.id]?.pending ? '测试中…' : '测试连接' }}
        </el-button>
        <el-button size="small" @click="removeLlm(row)">移除</el-button>
      </div>

      <div class="f3">
        <div class="field">
          <label>Base URL</label>
          <el-input v-model="row.baseUrl" placeholder="https://api.deepseek.com/v1" />
          <div class="tiny" style="margin-top:3px">填到 /v1 即可，不要带 /chat/completions</div>
        </div>
        <div class="field"><label>模型</label><el-input v-model="row.model" placeholder="deepseek-chat" /></div>
        <div class="field">
          <label>API Key {{ row.hasKey ? '（已保存，留空不改）' : '' }}</label>
          <div style="display:flex;gap:6px">
            <el-input v-model="row.keyInput" type="password" :placeholder="row.hasKey ? '••••••••（已保存）' : 'sk-...'" />
            <el-button size="small" v-if="row.hasKey" @click="clearLlmKey(row)">清除</el-button>
          </div>
        </div>
      </div>

      <div v-if="llmTests[row.id] && !llmTests[row.id].pending" class="llm-test" :class="llmTests[row.id].ok ? 'good' : 'bad'">
        <template v-if="llmTests[row.id].ok">
          连接正常 · 模型 <b>{{ llmTests[row.id].model }}</b> · {{ llmTests[row.id].latencyMs }}ms
        </template>
        <template v-else>
          连接失败 · {{ llmTests[row.id].reason }}
          <span v-if="llmTests[row.id].status === 402" class="tiny">（余额不足，需在该平台充值）</span>
          <span v-else-if="llmTests[row.id].status === 404" class="tiny">（404 多为 Base URL / 模型名不对：Base URL 填到 /v1 即可，不要带 /chat/completions，模型名按平台文档填写）</span>
          <span v-else-if="llmTests[row.id].status === 401" class="tiny">（Key 无效或不属于该平台）</span>
        </template>
      </div>
    </div>

    <div class="llm-foot">
      <el-button size="small" v-if="!addOpen" @click="addOpen = true">+ 添加供应商</el-button>
      <template v-else>
        <el-select v-model="addId" style="width:210px">
          <el-option v-for="p in s.llm.presets" :key="p.id" :label="p.label" :value="p.id" />
        </el-select>
        <el-input v-if="addId === 'custom'" v-model="addBase" placeholder="Base URL" style="width:210px" />
        <el-input v-if="addId === 'custom'" v-model="addModel" placeholder="模型名" style="width:150px" />
        <el-button type="primary" size="small" @click="addLlm">确认添加</el-button>
        <el-button size="small" @click="addOpen = false">取消</el-button>
      </template>
      <span class="sp" style="flex:1"></span>
      <el-checkbox v-model="llmFailover" class="tiny">失败时自动降级到下一个（默认关闭）</el-checkbox>
      <el-button type="primary" @click="saveLlm()">保存模型配置</el-button>
    </div>
    <div class="tiny" style="margin-top:6px">
      默认<b>选定即用</b>：选了 DeepSeek 就只打 DeepSeek，报错/余额不足会如实告诉你，不会偷偷换模型；
      只有勾上「自动降级」才按下面顺序换下一家。切上面单选项即刻生效，不用再点保存。
    </div>
  </div>
</template>

<style scoped>
.llm-card{border:1px solid var(--bd);border-radius:10px;padding:12px;margin-bottom:10px;background:#fbfcfd}
.llm-card.is-main{border-color:#bcd6c3;background:#f7fbf8}
.llm-card.off{opacity:.62;background:#f7f7f8}
.llm-hd{display:flex;align-items:center;gap:8px;margin-bottom:10px;flex-wrap:wrap}
.llm-pick{display:flex;align-items:center;gap:6px;margin:0;font-size:13.5px;cursor:pointer}
.llm-pick b{font-weight:600;color:var(--ink)}
.llm-test{margin-top:9px;font-size:12.5px;padding:7px 9px;border-radius:7px;line-height:1.5}
.llm-test.good{background:#eef7f0;color:#2f6b45}
.llm-test.bad{background:#fdf1f1;color:#963a3a;word-break:break-word}
.llm-foot{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:4px}
</style>
