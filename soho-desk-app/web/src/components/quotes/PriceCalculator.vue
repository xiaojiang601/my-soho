<script setup>
/**
 * 双向折算器：人民币底价 → 外币报价 / 外币成交价 → 结汇人民币。
 * 计算用的汇率缓冲、毛利都在组件内，点「留档」时把结果 emit 出去。
 */
import { computed, ref } from 'vue';
import { store } from '../../stores/app.js';
import { CURS, SYM } from '../../utils/constants.js';
import { fmtNum } from '../../utils/format.js';

const emit = defineEmits(['save']);

const cnyBase = ref(1280);
const buf = ref(2);
const gm = ref(0);
const cur = ref('USD');
const fx = ref(186);
const cur2 = ref('USD');
const qty = ref(200);

const rateOf = (c) => Number(store.state.rates?.[c]) || 1;
const fxCur = computed(() => CURS.filter((x) => x !== 'CNY'));

const calcPrice = computed(() => {
  const r = rateOf(cur.value);
  return (Number(cnyBase.value) || 0) / (r * (1 - (Number(buf.value) || 0) / 100)) * (1 + (Number(gm.value) || 0) / 100);
});
const rawPrice = computed(() => (Number(cnyBase.value) || 0) * (1 + (Number(gm.value) || 0) / 100) / rateOf(cur.value));
const settleCNY = computed(() => (Number(fx.value) || 0) * (Number(qty.value) || 0) * rateOf(cur2.value));
const perUnitCNY = computed(() => (Number(fx.value) || 0) * rateOf(cur2.value));

const bufferRisk = computed(() => {
  const b = Number(buf.value) || 0;
  if (b <= 0) return { level: 'warn', text: '未设缓冲：汇率单向下跌会直接吃掉利润' };
  if (b < 1.5) return { level: 'warn', text: '缓冲偏低（<1.5%），建议不低于 2%' };
  return { level: 'ok', text: `按汇率再跌 ${b}% 仍不亏本，报价已含汇率风险` };
});

function leaveRecord() {
  emit('save', {
    cur: cur.value,
    price: Number(calcPrice.value.toFixed(2)),
    qty: Number(qty.value) || 0,
    cnyBase: Number(cnyBase.value) || 0,
    rate: rateOf(cur.value),
    buf: Number(buf.value) || 0,
  });
}
</script>

<template>
  <div class="card">
    <div class="hd"><h3>双向折算器</h3><span class="hint">汇率取右侧汇率表</span></div>
    <div class="bd">
      <div class="calc">
        <div class="calc-box">
          <h4>人民币底价 → 外币报价</h4>
          <div class="f2" style="margin-bottom:8px">
            <div>
              <label class="tiny">人民币底价 ¥</label>
              <el-input-number v-model="cnyBase" :controls="false" :min="0" :step="0.01" :precision="2" />
            </div>
            <div>
              <label class="tiny">币种</label>
              <el-select v-model="cur">
                <el-option v-for="c in fxCur" :key="c" :label="c" :value="c" />
              </el-select>
            </div>
          </div>
          <div class="f2">
            <div>
              <label class="tiny">汇率缓冲 %</label>
              <el-input-number v-model="buf" :controls="false" :min="0" :max="30" :step="0.5" :precision="1" />
            </div>
            <div>
              <label class="tiny">目标毛利率 %</label>
              <el-input-number v-model="gm" :controls="false" :min="0" :max="200" :step="0.5" :precision="1" />
            </div>
          </div>
          <div class="out">
            <div class="lb">建议报价</div>
            <div class="vl">{{ SYM[cur] }}{{ fmtNum(calcPrice) }}<small>per pc</small></div>
            <div class="lb">裸折算 {{ SYM[cur] }}{{ fmtNum(rawPrice) }}（1 {{ cur }} = {{ rateOf(cur) }} CNY）+ {{ buf }}% 缓冲</div>
          </div>
          <div class="tiny" :style="{ marginTop: '7px', color: bufferRisk.level === 'ok' ? 'var(--ok)' : 'var(--warn)' }">
            {{ bufferRisk.text }}
          </div>
          <el-button size="small" style="margin-top:8px" @click="leaveRecord">留档这条报价</el-button>
        </div>

        <div class="calc-box">
          <h4>外币成交价 → 结汇人民币</h4>
          <div class="f2" style="margin-bottom:8px">
            <div>
              <label class="tiny">外币单价</label>
              <el-input-number v-model="fx" :controls="false" :min="0" :step="0.01" :precision="2" />
            </div>
            <div>
              <label class="tiny">币种</label>
              <el-select v-model="cur2">
                <el-option v-for="c in fxCur" :key="c" :label="c" :value="c" />
              </el-select>
            </div>
          </div>
          <div>
            <label class="tiny">数量 / 件数</label>
            <el-input-number v-model="qty" :controls="false" :min="0" :step="1" :value-on-clear="0" />
          </div>
          <div class="out">
            <div class="lb">结汇收入</div>
            <div class="vl">¥{{ fmtNum(settleCNY) }}<small>{{ qty }} 件</small></div>
            <div class="lb">单件折 ¥{{ fmtNum(perUnitCNY) }} · 1 {{ cur2 }} = {{ rateOf(cur2) }} CNY</div>
          </div>
          <div class="tiny" style="margin-top:7px">
            报价单务必写明 <b>Price valid for 15 days due to exchange rate fluctuation</b>。
          </div>
        </div>
      </div>
      <div class="note" style="margin-top:10px">
        缓冲的作用：按「汇率再跌 X% 仍不亏」来报价，把汇率风险前置进价格。改汇率表会同步影响看板折算与 PI 折人民币金额。
      </div>
    </div>
  </div>
</template>
