<script setup>
/** 汇率表：1 单位外币折多少人民币，改完立即保存并刷新看板折算 */
import { store, loadDashboard } from '../../stores/app.js';
import { updateSettings } from '../../api/settings.js';
import { toast } from '../../utils/dialog.js';
import { CUR_ZH, SYM } from '../../utils/constants.js';

async function saveRate(code, v) {
  const value = Number(v);
  if (!(value > 0)) { toast('汇率必须大于 0', 'error'); return; }
  try {
    const prev = store.state.rates[code];
    store.state.rates[code] = value;
    await updateSettings({ rates: { [code]: value } });
    toast(`${code} 汇率已更新为 ${value}`, 'ok');
    loadDashboard().catch(() => {});
    return prev;
  } catch (err) {
    toast(err.message, 'error');
  }
}
</script>

<template>
  <div class="card">
    <div class="hd"><h3>汇率表</h3><span class="hint">1 单位外币 = 多少人民币 · 改完自动保存</span></div>
    <div class="bd">
      <div class="rate-grid">
        <div v-for="c in Object.keys(store.state.rates)" :key="c" class="rate-cell">
          <div class="c">{{ c }}<span>{{ CUR_ZH[c] || c }} {{ SYM[c] }}</span></div>
          <el-input-number
            :model-value="store.state.rates[c]" :controls="false" :step="0.0001"
            :disabled="c === 'CNY'" @change="(v) => saveRate(c, v)"
          />
        </div>
      </div>
      <div class="note" style="margin-top:10px">
        真实成交以银行结汇单为准，这里只是报价基准。若客户用外币付款而你在人民币成本口径，建议在报价里保留 2–3% 缓冲。
      </div>
    </div>
  </div>
</template>
