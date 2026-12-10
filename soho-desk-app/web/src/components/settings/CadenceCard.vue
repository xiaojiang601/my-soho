<script setup>
/**
 * 跟进节奏与提醒阈值。
 *
 * cadence：每个客户阶段默认几天跟一次。客户可单独覆盖（crm 页的 cadenceDays），
 *          这里改的只是「没单独设过」的那部分，已覆盖的客户不受影响。
 * reminders：待办中心的各源触发阈值。原先是硬编码，SOHO 的节奏差异很大
 *          （有人 3 天一跟，有人 7 天），所以全部开放成可调。
 */
import { computed, ref } from 'vue';
import { store, loadState, loadTodos } from '../../stores/app.js';
import { toast } from '../../utils/dialog.js';
import { updateSettings } from '../../api/settings.js';

const STAGES = ['意向', '跟进中', '已成交', '已流失'];

/** 服务端只下发非敏感字段，这里按默认值兜底，避免旧数据缺字段时输入框空白 */
const DEFAULTS = { 意向: 2, 跟进中: 4, 已成交: 30, 已流失: 90 };
const R_DEFAULTS = {
  enabled: true, followDays: 0, shipWarningDays: 7, quoteExpireDays: 5,
  replyHours: 24, unreceivableDays: 30, desktop: true,
};

const cadence = ref({ ...DEFAULTS, ...(store.state.settings.cadence || {}) });
const rem = ref({ ...R_DEFAULTS, ...(store.state.settings.reminders || {}) });
const saving = ref(false);

/** 有多少客户单独设过节奏——说明这行默认值对它们无效 */
const overridden = computed(() => store.state.customers.filter((c) => c.cadenceDays > 0).length);

const REM_ITEMS = [
  { key: 'followDays', label: '跟进到期提醒', desc: '超过跟进节奏 N 天未联系时提醒；0 表示到期当天即提醒', unit: '天', min: 0, max: 60 },
  { key: 'shipWarningDays', label: '交期临近预警', desc: '距离预计交期还剩几天开始提醒', unit: '天', min: 0, max: 60 },
  { key: 'quoteExpireDays', label: '报价有效期提醒', desc: '报价到期前几天提醒你回访客户', unit: '天', min: 0, max: 60 },
  { key: 'replyHours', label: '消息超时未回', desc: '客户消息超过 N 小时未回复即视为待办', unit: '小时', min: 1, max: 240 },
  { key: 'unreceivableDays', label: '货款逾期提醒', desc: '过了交期 N 天仍未收齐尾款时提醒', unit: '天', min: 1, max: 180 },
];

async function save() {
  saving.value = true;
  try {
    const c = {};
    STAGES.forEach((s) => { c[s] = Math.max(1, Number(cadence.value[s]) || DEFAULTS[s]); });
    await updateSettings({ cadence: c, reminders: { ...rem.value } });
    await loadState();
    await loadTodos();
    toast('节奏与提醒已保存，待办中心已按新阈值刷新', 'ok');
  } catch (e) {
    toast(e.message, 'error');
  } finally {
    saving.value = false;
  }
}

function resetCadence() {
  cadence.value = { ...DEFAULTS };
  toast('已填回推荐节奏，记得点保存');
}
</script>

<template>
  <div class="card">
    <div class="hd">
      <h3>跟进节奏与提醒</h3>
      <span class="hint">决定待办中心什么算「该做了」</span>
    </div>
    <div class="bd">
      <div class="sec-t">每个阶段默认几天跟一次</div>
      <div class="cad-grid" style="margin-bottom:6px">
        <div v-for="s in STAGES" :key="s" class="cad-cell">
          <div class="st">{{ s }}</div>
          <el-input-number v-model="cadence[s]" :min="1" :max="365" :controls="false" size="small" />
          <div class="tiny" style="margin-top:3px">天</div>
        </div>
      </div>
      <div class="tiny" style="margin-bottom:12px">
        <template v-if="overridden">
          已为 <b>{{ overridden }}</b> 家客户单独设置节奏，它们不受这里影响（在客户详情里清除单独设置即可回到默认）。
        </template>
        <template v-else>目前所有客户都使用这套默认节奏。</template>
        <el-button size="small" text style="margin-left:4px" @click="resetCadence">填回推荐值</el-button>
      </div>

      <div class="hr"></div>

      <div class="sec-t" style="display:flex;align-items:center;justify-content:space-between">
        <span>提醒阈值</span>
        <label class="chk">
          <el-switch v-model="rem.enabled" size="small" />
          启用自动提醒
        </label>
      </div>

      <div class="rem-list" :style="{ opacity: rem.enabled ? 1 : 0.5 }">
        <div v-for="it in REM_ITEMS" :key="it.key" class="rem-row">
          <div class="rem-l">
            {{ it.label }}
            <span>{{ it.desc }}</span>
          </div>
          <el-input-number
            v-model="rem[it.key]" :min="it.min" :max="it.max"
            :disabled="!rem.enabled" :controls="false" size="small"
          />
          <div class="rem-u">{{ it.unit }}</div>
        </div>
      </div>

      <div class="rowline" style="margin-top:12px;gap:10px;flex-wrap:wrap">
        <label class="chk">
          <el-switch v-model="rem.desktop" size="small" :disabled="!rem.enabled" />
          紧急待办弹桌面通知
        </label>
        <span class="sp" style="flex:1"></span>
        <el-button type="primary" :loading="saving" @click="save">保存</el-button>
      </div>
      <div class="tiny" style="margin-top:7px">
        桌面通知需要浏览器授权，授权按钮在待办中心右上角；被拒后需在浏览器地址栏的站点设置里重新开启。
      </div>
    </div>
  </div>
</template>
