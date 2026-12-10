<script setup>
/** WhatsApp 消息模板：内置模板只可改名/启停，正文锁死；自定义模板按 Meta 后台审核版本登记 */
import { computed, ref } from 'vue';
import { store, loadState } from '../../stores/app.js';
import { toast, confirmDelete } from '../../utils/dialog.js';
import { updateSettings } from '../../api/settings.js';
import { waLangLabel } from '../../utils/format.js';
import { WA_LANGS } from '../../utils/constants.js';

const s = computed(() => store.state.settings);
const waTplRows = ref([]);
const tplOpen = ref(false);
const tplNew = ref({ label: '', name: '', lang: 'en_US', paramCount: 2 });
const tplPeek = ref('');

function syncTemplates() {
  waTplRows.value = (s.value.channels?.whatsapp?.templates || []).map((t) => ({ ...t }));
}
syncTemplates();

/** 只提交模板列表；渠道凭证由 ChannelsCard 单独保存，服务端按字段合并 */
async function saveTemplates() {
  const templates = waTplRows.value.map((t) => ({
    id: t.id, name: t.name, label: t.label, lang: t.lang, langLabel: t.langLabel,
    category: t.category, about: t.about, body: t.body, bodyZh: t.bodyZh,
    enabled: t.enabled, builtin: t.builtin,
    params: (t.params || []).map((p) => ({ key: p.key, label: p.label, example: p.example })),
  }));
  try {
    await updateSettings({ channels: { whatsapp: { templates } } });
    await loadState();
    syncTemplates();
    return true;
  } catch (e) { toast(e.message, 'error'); return false; }
}

async function addTemplate() {
  const label = tplNew.value.label.trim();
  const name = tplNew.value.name.trim();
  if (!label || !name) return toast('显示名和模板名都要填', 'error');
  if (!/^[a-z0-9_]+$/.test(name)) return toast('模板名只能用小写字母、数字和下划线（须与 Meta 后台一致）', 'error');
  if (waTplRows.value.some((t) => t.name === name)) return toast('已存在同名模板', 'error');
  const n = Math.min(Math.max(Number(tplNew.value.paramCount) || 0, 0), 10);
  waTplRows.value.push({
    id: 'custom_' + name,
    name,
    label,
    lang: tplNew.value.lang || 'en_US',
    langLabel: waLangLabel(tplNew.value.lang || 'en_US'),
    category: 'MARKETING',
    about: '自定义模板（正文以 Meta 后台审核通过的版本为准）',
    params: Array.from({ length: n }, (_, i) => ({ key: 'p' + (i + 1), label: `变量 {{${i + 1}}}`, example: '' })),
    enabled: true,
    builtin: false,
  });
  tplOpen.value = false;
  tplNew.value = { label: '', name: '', lang: 'en_US', paramCount: 2 };
  await saveTemplates();
}

async function removeTemplate(t) {
  if (!(await confirmDelete(`删除模板「${t.label}」？`, { detail: '只影响本系统的模板列表，不会删除 Meta 后台的模板。' }))) return;
  waTplRows.value = waTplRows.value.filter((x) => x.id !== t.id);
  await saveTemplates();
}

async function toggleTemplate(t) {
  const row = waTplRows.value.find((x) => x.id === t.id);
  if (row) row.enabled = t.enabled;
  await saveTemplates();
}
</script>

<template>
  <div class="card">
    <div class="hd">
      <h3>WhatsApp 消息模板</h3>
      <span class="hint">24 小时窗口外、或第一次接触对方时用</span>
    </div>
    <div class="bd">
      <div class="note" style="margin-bottom:12px">
        普通文本只能在客户最后一次发言后的 <b>24 小时</b>内发送；超出后平台会报错，必须改发<b>已审核的模板消息</b>。
        模板要先去 Meta 商务管理平台（WhatsApp Manager → 消息模板）创建并审核通过，<b>模板名与正文必须与这里完全一致</b>，
        否则会返回 132000 / 132001。
      </div>

      <div v-for="t in waTplRows" :key="t.id" class="tpl-card">
        <div class="tpl-hd">
          <b>{{ t.label }}</b>
          <el-tag type="primary" v-if="t.builtin">内置</el-tag>
          <el-tag type="info">{{ waLangLabel(t.lang) }}</el-tag>
          <el-tag type="info">{{ t.params.length }} 个变量</el-tag>
          <span class="sp" style="flex:1"></span>
          <el-checkbox v-model="t.enabled" class="tiny" @change="toggleTemplate(t)">可用</el-checkbox>
          <el-button size="small" v-if="t.body" @click="tplPeek = tplPeek === t.id ? '' : t.id">
            {{ tplPeek === t.id ? '收起正文' : '查看正文' }}
          </el-button>
          <el-button size="small" v-if="!t.builtin" @click="removeTemplate(t)">删除</el-button>
        </div>
        <div class="tiny" style="margin-top:2px">
          Meta 模板名 <code>{{ t.name }}</code>{{ t.about ? ' · ' + t.about : '' }}
        </div>
        <div v-if="tplPeek === t.id" class="tpl-body">{{ t.body }}</div>
      </div>

      <div v-if="!tplOpen" class="tpl-foot">
        <el-button size="small" @click="tplOpen = true">+ 添加已在 Meta 审核通过的模板</el-button>
      </div>
      <div v-else class="tpl-add">
        <div class="f3">
          <div class="field"><label>显示名</label><el-input v-model="tplNew.label" placeholder="例如 报价后跟进" /></div>
          <div class="field"><label>Meta 模板名</label><el-input v-model="tplNew.name" placeholder="quote_followup_v1" /></div>
          <div class="field">
            <label>语言代码</label>
            <el-select v-model="tplNew.lang" filterable style="width:100%">
              <el-option
                v-for="l in WA_LANGS" :key="l[0]" :value="l[0]"
                :label="l[2] ? `${l[1]} · ${l[2]}` : l[1]"
              />
            </el-select>
          </div>
          <div class="field">
            <label>变量个数</label>
            <el-input-number v-model="tplNew.paramCount" :min="0" :max="10" :controls="false" style="width:100%" />
          </div>
        </div>
        <div style="display:flex;gap:8px">
          <el-button type="primary" size="small" @click="addTemplate">确认添加</el-button>
          <el-button size="small" @click="tplOpen = false">取消</el-button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.tpl-card{border:1px solid var(--bd);border-radius:10px;padding:10px 12px;margin-bottom:9px;background:#fbfcfd}
.tpl-hd{display:flex;align-items:center;gap:7px;font-size:13px;flex-wrap:wrap}
.tpl-body{margin-top:9px;background:#f6f8fa;border:1px solid var(--bd2);border-radius:8px;padding:10px 12px;font-size:12.5px;line-height:1.72;white-space:pre-wrap;word-break:break-word;color:#3f4b58}
.tpl-add{border:1px dashed var(--bd);border-radius:10px;padding:11px 12px;background:#fcfdfe}
.tpl-foot{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:4px}
</style>
