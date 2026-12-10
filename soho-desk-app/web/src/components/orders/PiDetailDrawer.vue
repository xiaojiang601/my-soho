<script setup>
/**
 * PI 详情抽屉：一张订单从「签回到签收」的全部信息，四个标签页。
 *
 *  进度  执行节点时间线（10 个节点，点一下即打点）+ 船务单证信息
 *  单证  包装数据 + CI / 装箱单预览导出 + 附件
 *  毛利  成本明细与毛利（成本没填就明确说"算不出"）
 *  收款  收款记录、付款进度、PI 导出
 *
 * 之所以做成抽屉而不是新页面：业务上是「看这一单」，不是「管理一类数据」。
 * 关掉抽屉就回到列表，上下文不丢。
 */
import { computed, onMounted, ref, watch } from "vue";
import {
  store,
  loadState,
  loadDashboard,
  loadTodos,
} from "../../stores/app.js";
import { toast, confirmAsk, confirmDelete } from "../../utils/dialog.js";
import { useMediaQuery } from "../../composables/useMediaQuery.js";
import {
  fetchMilestones,
  stampMilestone,
  undoMilestone,
  updateShipDoc,
  updatePacking,
  updateCost,
  exportCiPdf,
  exportPlPdf,
  listAttachments,
  uploadAttachment,
  deleteAttachment,
} from "../../api/trade.js";
import { exportPiPdf } from "../../api/pis.js";
import { saveBlob } from "../../utils/download.js";
import { money, fmtNum } from "../../utils/format.js";
import { piTotal, piPaid, payStatus, paidPct } from "../../utils/trade.js";
import { todayStr, diffDays } from "../../utils/date.js";
import { tagType, payClass, orderClass } from "../../utils/status.js";

const props = defineProps({ pi: { type: Object, required: true } });
const emit = defineEmits(["close", "changed"]);

/** 与客户轨迹抽屉保持一致：窄屏全宽、宽屏 640，两处抽屉宽度必须相同 */
const narrow = useMediaQuery("(max-width: 760px)");
const drawerSize = computed(() => (narrow.value ? "100%" : 640));

const tab = ref("progress");
const pi = computed(
  () => store.state.pis.find((p) => p.id === props.pi.id) || props.pi,
);

/* ---------------- 执行节点 ---------------- */
const ms = ref(null);
const nodeNote = ref("");
const pendingKey = ref("");

async function loadMs() {
  try {
    ms.value = await fetchMilestones(pi.value.id);
  } catch {
    ms.value = null;
  }
}

async function stamp(node) {
  if (!node.reached && pendingKey.value !== node.key) {
    // 第一次点：展开备注输入，再点一次才落章，避免误触
    pendingKey.value = node.key;
    return;
  }
  try {
    await stampMilestone(pi.value.id, node.key, {
      date: todayStr(),
      note: nodeNote.value,
    });
    nodeNote.value = "";
    pendingKey.value = "";
    await Promise.all([loadMs(), loadState(), loadDashboard(), loadTodos()]);
    toast(`已记录「${node.label}」`, "ok");
    emit("changed");
  } catch (e) {
    toast(e.message, "error");
  }
}

async function undo(node) {
  if (
    !(await confirmAsk(`撤销「${node.label}」的完成标记？`, {
      title: "撤销节点",
      confirmText: "撤销",
    }))
  )
    return;
  try {
    await undoMilestone(pi.value.id, node.key);
    await Promise.all([loadMs(), loadState(), loadTodos()]);
    toast("已撤销", "ok");
  } catch (e) {
    toast(e.message, "error");
  }
}

/* ---------------- 船务单证 ---------------- */
const sd = ref({
  blNo: "",
  vessel: "",
  container: "",
  customsNo: "",
  portLoading: "",
  portDischarge: "",
});
watch(
  pi,
  (p) => {
    sd.value = { ...sd.value, ...(p.shipDoc || {}) };
  },
  { immediate: true, deep: true },
);

async function saveShipDoc() {
  try {
    await updateShipDoc(pi.value.id, sd.value);
    await loadState();
    toast("船务信息已保存", "ok");
  } catch (e) {
    toast(e.message, "error");
  }
}

/* ---------------- 包装 ---------------- */
const pk = ref({
  cartons: "",
  gw: "",
  nw: "",
  cbm: "",
  hsCode: "",
  origin: "CHINA",
  marks: "",
  payment: "",
});
watch(
  pi,
  (p) => {
    pk.value = { ...pk.value, ...(p.packing || {}) };
  },
  { immediate: true, deep: true },
);

const packMissing = computed(() => {
  const miss = [];
  const v = pk.value;
  if (!v.cartons) miss.push("箱数");
  if (!v.gw) miss.push("毛重");
  if (!v.nw) miss.push("净重");
  if (!v.hsCode) miss.push("HS 编码");
  return miss;
});

async function savePacking() {
  try {
    await updatePacking(pi.value.id, pk.value);
    await loadState();
    toast("包装数据已保存", "ok");
  } catch (e) {
    toast(e.message, "error");
  }
}

async function downloadCi() {
  try {
    const { blob, filename } = await exportCiPdf(pi.value.id);
    saveBlob(blob, filename);
    toast("商业发票已导出", "ok");
  } catch (e) {
    toast(e.message, "error");
  }
}

async function downloadPl() {
  try {
    const { blob, filename } = await exportPlPdf(pi.value.id);
    saveBlob(blob, filename);
    toast("装箱单已导出", "ok");
  } catch (e) {
    toast(e.message, "error");
  }
}

async function downloadPi() {
  try {
    const { blob, filename } = await exportPiPdf(
      pi.value.id,
      pi.value.lang || "",
    );
    saveBlob(blob, filename);
    toast("PI 已导出", "ok");
  } catch (e) {
    toast(e.message, "error");
  }
}

/* ---------------- 成本与毛利 ---------------- */
const COST_FIELDS = [
  { key: "purchase", label: "采购成本", hint: "向工厂拿货的含税价" },
  { key: "freight", label: "海运费", hint: "整票合计，不是单价" },
  { key: "insurance", label: "保险", hint: "CIF 才有" },
  { key: "customs", label: "报关 / 拖车", hint: "含报关行与内陆运费" },
  { key: "bank", label: "银行费用", hint: "电报费、手续费、汇损" },
  { key: "commission", label: "佣金 / 其他", hint: "中间人佣金、认证摊销" },
];

const cost = ref({
  purchase: 0,
  freight: 0,
  insurance: 0,
  customs: 0,
  bank: 0,
  commission: 0,
  note: "",
});
watch(
  pi,
  (p) => {
    cost.value = { ...cost.value, ...(p.cost || {}) };
  },
  { immediate: true, deep: true },
);

const rate = computed(() => Number(store.state.rates?.[pi.value.cur]) || 1);
const revenueCNY = computed(() => piTotal(pi.value) * rate.value);
const costCNY = computed(() =>
  COST_FIELDS.reduce((s, f) => s + (Number(cost.value[f.key]) || 0), 0),
);
const profitKnown = computed(() => costCNY.value > 0 && revenueCNY.value > 0);
const profitCNY = computed(() => revenueCNY.value - costCNY.value);
const margin = computed(() =>
  revenueCNY.value > 0 ? profitCNY.value / revenueCNY.value : 0,
);

async function saveCost() {
  try {
    await updateCost(pi.value.id, cost.value);
    await loadState();
    await loadDashboard();
    toast("成本已保存，看板毛利已更新", "ok");
  } catch (e) {
    toast(e.message, "error");
  }
}

/* ---------------- 附件 ---------------- */
const files = ref([]);
const uploading = ref(false);
const fileInput = ref(null);

async function loadFiles() {
  try {
    files.value = await listAttachments({ piId: pi.value.id });
  } catch {
    files.value = [];
  }
}

function pickFile() {
  fileInput.value?.click();
}

async function onFile(e) {
  const f = e.target.files?.[0];
  e.target.value = "";
  if (!f) return;
  if (f.size > 20 * 1024 * 1024) return toast("文件超过 20MB", "error");
  uploading.value = true;
  try {
    const data = await new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () =>
        resolve(String(r.result).replace(/^data:[^;]+;base64,/, ""));
      r.onerror = () => reject(new Error("读取文件失败"));
      r.readAsDataURL(f);
    });
    await uploadAttachment({
      name: f.name,
      data,
      piId: pi.value.id,
      customerId: pi.value.custId,
      kind: "doc",
    });
    await loadFiles();
    toast("已上传：" + f.name, "ok");
  } catch (err) {
    toast(err.message, "error");
  } finally {
    uploading.value = false;
  }
}

async function removeFile(f) {
  if (
    !(await confirmDelete(`删除附件「${f.name}」？`, {
      detail: "文件会一并从磁盘删除。",
    }))
  )
    return;
  try {
    await deleteAttachment(f.id);
    await loadFiles();
    toast("已删除", "ok");
  } catch (e) {
    toast(e.message, "error");
  }
}

/* ---------------- 展示辅助 ---------------- */
const cust = computed(
  () => store.state.customers.find((c) => c.id === pi.value.custId) || {},
);
const total = computed(() => piTotal(pi.value));
const paid = computed(() => piPaid(pi.value));
const gap = computed(() => total.value - paid.value);
const pct = computed(() => paidPct(pi.value));

function nodeLevel(n) {
  if (n.reached) return "done";
  if (n.key === ms.value?.nextKey) return "next";
  return "idle";
}

onMounted(async () => {
  await Promise.all([loadMs(), loadFiles()]);
});
</script>

<template>
  <el-drawer
    :model-value="true"
    direction="rtl"
    :size="drawerSize"
    :with-header="false"
    class="pi-drawer"
    @close="emit('close')"
  >
    <div class="pd">
      <header class="pd-hd">
        <div>
          <div class="pd-name num">{{ pi.no }}</div>
          <div class="pd-sub">
            {{ cust.company || "未关联客户" }}
            <template v-if="cust.name"> · {{ cust.name }}</template>
            · {{ pi.incoterm }} · 交期 {{ pi.ship || "未定" }}
            <span
              v-if="pi.ship && !pi.order?.includes('已完成')"
              :class="{ 'pd-late': diffDays(todayStr(), pi.ship) < 0 }"
            >
              （{{
                diffDays(todayStr(), pi.ship) < 0
                  ? "已过 " + -diffDays(todayStr(), pi.ship) + " 天"
                  : diffDays(todayStr(), pi.ship) + " 天后"
              }}）
            </span>
          </div>
        </div>
        <button class="pd-x" type="button" title="关闭" @click="emit('close')">
          ✕
        </button>
      </header>

      <!-- 事实栏：与客户轨迹的 .tl-facts 同构，一眼看完这单的状态 -->
      <div class="pd-facts">
        <el-tag :type="tagType(payClass(payStatus(pi)))">{{
          payStatus(pi)
        }}</el-tag>
        <el-tag :type="tagType(orderClass(pi.order))">{{ pi.order }}</el-tag>
        <span class="pd-amt">
          <b class="num">{{ money(total, pi.cur) }}</b>
          <span class="tiny">已收 {{ money(paid, pi.cur) }}</span>
          <span v-if="gap > 0" class="tiny" style="color: var(--dan)"
            >未收 {{ money(gap, pi.cur) }}</span
          >
        </span>
        <span class="pd-pct">
          <span class="bar" style="flex: 1"
            ><i
              :class="pct >= 100 ? 'full' : pct === 0 ? 'zero' : ''"
              :style="{ width: pct + '%' }"
            ></i
          ></span>
          <span class="tiny num">{{ pct }}%</span>
        </span>
      </div>

      <div class="pd-tabs">
        <button
          v-for="t in [
            { k: 'progress', l: '执行进度' },
            { k: 'doc', l: '包装单证' },
            { k: 'profit', l: '成本毛利' },
            { k: 'pay', l: '收款与文件' },
          ]"
          :key="t.k"
          type="button"
          class="pd-tab"
          :class="{ on: tab === t.k }"
          @click="tab = t.k"
        >
          {{ t.l }}
        </button>
        <div style="flex: 1"></div>
        <el-button size="small" @click="downloadPi">导出 PI</el-button>
      </div>

      <div class="pd-bd">
        <!-- 执行进度 -->
        <div v-if="tab === 'progress'">
          <div v-if="!ms" class="tiny">加载中…</div>
          <template v-else>
            <div class="tiny" style="margin-bottom: 10px">
              已完成 {{ ms.list.filter((n) => n.reached).length }} /
              {{ ms.list.length }} 个节点 · 当前处于「{{
                ms.list.find((n) => n.key === ms.currentKey)?.label || "未启动"
              }}」
            </div>

            <div class="tl">
              <div
                v-for="n in ms.list"
                :key="n.key"
                class="tl-node"
                :class="nodeLevel(n)"
              >
                <div class="tl-mark" @click="stamp(n)">
                  <span v-if="n.reached">✓</span>
                </div>
                <div class="tl-body">
                  <div class="tl-label">
                    {{ n.label }}
                    <span class="tiny" style="font-weight: 400">{{
                      n.hint
                    }}</span>
                  </div>
                  <div v-if="n.reached" class="tiny">
                    {{ n.date }}
                    <button class="tl-undo" @click="undo(n)">撤销</button>
                  </div>
                  <div v-if="n.note" class="tiny">{{ n.note }}</div>

                  <div v-if="pendingKey === n.key" class="tl-quick">
                    <el-input
                      v-model="nodeNote"
                      size="small"
                      placeholder="备注（可空），再点一次节点确认"
                      @keyup.enter="stamp(n)"
                    />
                  </div>
                </div>
                <el-button
                  v-if="!n.reached && pendingKey !== n.key"
                  size="small"
                  text
                  @click="stamp(n)"
                  >标记完成</el-button
                >
              </div>
            </div>

            <div class="hr"></div>
            <h4 class="sec-t">船务信息</h4>
            <div class="f2">
              <div class="field">
                <label>提单号 B/L</label
                ><el-input
                  v-model="sd.blNo"
                  size="small"
                  placeholder="SHZ1234567"
                />
              </div>
              <div class="field">
                <label>船名 / 航次</label
                ><el-input
                  v-model="sd.vessel"
                  size="small"
                  placeholder="COSCO SHIPPING / 052W"
                />
              </div>
              <div class="field">
                <label>柜号</label
                ><el-input
                  v-model="sd.container"
                  size="small"
                  placeholder="CSNU1234567"
                />
              </div>
              <div class="field">
                <label>报关单号</label
                ><el-input
                  v-model="sd.customsNo"
                  size="small"
                  placeholder="310120260012345678"
                />
              </div>
              <div class="field">
                <label>起运港</label
                ><el-input
                  v-model="sd.portLoading"
                  size="small"
                  placeholder="NINGBO, CHINA"
                />
              </div>
              <div class="field">
                <label>目的港</label
                ><el-input
                  v-model="sd.portDischarge"
                  size="small"
                  placeholder="HAMBURG, GERMANY"
                />
              </div>
            </div>
            <el-button size="small" type="primary" plain @click="saveShipDoc"
              >保存船务信息</el-button
            >
          </template>
        </div>

        <!-- 包装单证 -->
        <div v-else-if="tab === 'doc'">
          <div
            v-if="packMissing.length"
            class="note"
            style="
              margin-bottom: 12px;
              border-color: #f0dca8;
              background: #fff8e8;
              color: #8a6100;
            "
          >
            还缺 <b>{{ packMissing.join("、") }}</b
            >，报关或银行审单可能被退。
          </div>

          <div class="f3">
            <div class="field">
              <label>箱数</label
              ><el-input-number
                v-model="pk.cartons"
                :controls="false"
                :min="0"
              />
            </div>
            <div class="field">
              <label>毛重 KGS</label
              ><el-input-number
                v-model="pk.gw"
                :controls="false"
                :min="0"
                :precision="1"
              />
            </div>
            <div class="field">
              <label>净重 KGS</label
              ><el-input-number
                v-model="pk.nw"
                :controls="false"
                :min="0"
                :precision="1"
              />
            </div>
          </div>
          <div class="f2">
            <div class="field">
              <label>体积 CBM</label
              ><el-input-number
                v-model="pk.cbm"
                :controls="false"
                :min="0"
                :precision="2"
              />
            </div>
            <div class="field">
              <label>HS 编码</label
              ><el-input v-model="pk.hsCode" placeholder="8413600090" />
            </div>
          </div>
          <div class="f2">
            <div class="field">
              <label>原产国</label
              ><el-input v-model="pk.origin" placeholder="CHINA" />
            </div>
            <div class="field">
              <label>付款条件（英文，进发票）</label
              ><el-input
                v-model="pk.payment"
                placeholder="30% T/T IN ADVANCE, BALANCE BEFORE SHIPMENT"
              />
            </div>
          </div>
          <div class="field">
            <label>唛头 Shipping Marks</label>
            <el-input
              v-model="pk.marks"
              type="textarea"
              :rows="3"
              placeholder="KAVIN&#10;MUMBAI&#10;C/NO.1-24"
            />
          </div>
          <el-button size="small" type="primary" plain @click="savePacking"
            >保存包装数据</el-button
          >

          <div class="hr"></div>
          <h4 class="sec-t">单证导出</h4>
          <div class="doc-btns">
            <el-button size="small" @click="downloadPi">PI 形式发票</el-button>
            <el-button size="small" @click="downloadCi">商业发票 CI</el-button>
            <el-button size="small" @click="downloadPl">装箱单 PL</el-button>
          </div>
          <div class="tiny" style="margin-top: 8px">
            CI 与 PL
            全英文、从本单明细与上面包装数据生成，与报关资料保持一致；改完记得先「保存包装数据」再导出。
          </div>
        </div>

        <!-- 成本毛利 -->
        <div v-else-if="tab === 'profit'">
          <div class="profit-hd">
            <div>
              <div class="tiny">收入（折人民币，按锁价汇率 {{ rate }}）</div>
              <div class="profit-v num">¥{{ fmtNum(revenueCNY) }}</div>
            </div>
            <div>
              <div class="tiny">成本合计</div>
              <div class="profit-v num">¥{{ fmtNum(costCNY) }}</div>
            </div>
            <div>
              <div class="tiny">毛利</div>
              <div
                class="profit-v num"
                :style="{
                  color: profitKnown
                    ? profitCNY >= 0
                      ? 'var(--ok)'
                      : 'var(--dan)'
                    : 'var(--mut)',
                }"
              >
                {{ profitKnown ? "¥" + fmtNum(profitCNY) : "—" }}
              </div>
            </div>
            <div>
              <div class="tiny">毛利率</div>
              <div
                class="profit-v num"
                :style="{ color: profitKnown ? 'inherit' : 'var(--mut)' }"
              >
                {{ profitKnown ? (margin * 100).toFixed(1) + "%" : "—" }}
              </div>
            </div>
          </div>

          <div v-if="!profitKnown" class="note" style="margin-bottom: 12px">
            还没有填成本，所以算不出毛利。<b>不填不等于赚 0</b
            >——这里宁可显示「—」，也不给一个假的 0。
          </div>

          <div v-for="f in COST_FIELDS" :key="f.key" class="cost-row">
            <div>
              <div class="cost-l">{{ f.label }}</div>
              <div class="tiny">{{ f.hint }}</div>
            </div>
            <el-input-number
              v-model="cost[f.key]"
              :controls="false"
              :min="0"
              :precision="2"
              class="cost-in"
            />
          </div>

          <div class="field" style="margin-top: 10px">
            <label>成本备注</label>
            <el-input
              v-model="cost.note"
              placeholder="例如：不含退税；运费按 12 月 3 日订舱价"
            />
          </div>
          <el-button size="small" type="primary" plain @click="saveCost"
            >保存成本</el-button
          >

          <div class="note" style="margin-top: 12px">
            口径：收入 = 明细合计 × 锁价汇率；成本 = 以上六项之和（人民币）。
            <b>不含退税</b>——退税率按 HS
            编码差异大，硬算会把毛利算高一截，需要的话在备注里单独记。
          </div>
        </div>

        <!-- 收款与文件 -->
        <div v-else>
          <h4 class="sec-t">收款记录</h4>
          <div
            v-if="!(pi.receipts || []).length"
            class="tiny"
            style="margin-bottom: 10px"
          >
            还没有收款记录
          </div>
          <div v-for="(r, i) in pi.receipts || []" :key="i" class="logitem">
            <time>{{ r.d }}</time>
            <span class="num">{{ money(r.a, pi.cur) }}</span>
          </div>
          <div class="tiny" style="margin-top: 8px">
            登记收款请回列表点「登记收款」，付款状态由记录自动推导。
          </div>

          <div class="hr"></div>
          <h4 class="sec-t">附件（证书 / 图纸 / 提单 / 回签件）</h4>
          <div class="doc-btns" style="margin-bottom: 10px">
            <el-button size="small" :loading="uploading" @click="pickFile"
              >＋ 上传附件</el-button
            >
            <input
              ref="fileInput"
              type="file"
              style="display: none"
              accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,.zip,.txt,.csv"
              @change="onFile"
            />
          </div>
          <div v-if="!files.length" class="tiny">还没有附件</div>
          <div v-for="f in files" :key="f.id" class="file-row">
            <span class="file-ic">▤</span>
            <a :href="f.url" class="file-n" :download="f.name">{{ f.name }}</a>
            <span class="tiny">{{ f.sizeText }}</span>
            <button class="tl-undo" @click="removeFile(f)">删除</button>
          </div>
          <div class="tiny" style="margin-top: 10px">
            支持 PDF / 图片 / Office / 压缩包，单文件 20MB 以内。
          </div>
        </div>
      </div>
    </div>
  </el-drawer>
</template>

<style scoped>
/* 版式刻意对齐 customer/CustomerTimeline.vue 的 .tl-* —— 两个抽屉看起来要像同一个产品：
   .pd-hd/.tl-hd、.pd-facts/.tl-facts、.pd-tab/.tl-tab、.pd-bd/.tl-body 一一对应。 */
/* width:100% 是必须的，不是冗余：
   .pd 是 el-drawer__body（display:flex）里唯一的子项，默认 flex:0 1 auto，
   auto 意味着宽度基准取「内容宽度」——某个 tab 里内容一宽，.pd 就跟着变宽
   （494 → 524），把 body 的左右 padding 挤掉，视觉上右边就贴边了。
   min-width:0 只允许它缩到 0，并不会让它「按容器宽度来」，
   所以必须显式给 width:100% 把基准锁死在容器上。 */
.pd {
  display: flex;
  flex-direction: column;
  height: 100%;
  gap: 0;
  width: 100%;
  max-width: 100%;
  min-width: 0;
}
.pd-hd {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 2px 0 10px;
  border-bottom: 1px solid var(--bd2);
}
.pd-name {
  font-size: 16px;
  font-weight: 600;
  color: var(--ink);
  line-height: 1.3;
  letter-spacing: -0.2px;
}
.pd-sub {
  font-size: 12px;
  color: var(--mut);
  margin-top: 3px;
  line-height: 1.5;
}
.pd-late {
  color: var(--dan);
}
.pd-x {
  margin-left: auto;
  width: 26px;
  height: 26px;
  border: 0;
  background: transparent;
  color: var(--mut);
  cursor: pointer;
  font-size: 14px;
  border-radius: 6px;
  flex: 0 0 26px;
}
.pd-x:hover {
  background: #f1f4f7;
  color: var(--ink);
}

/* 事实栏：标签 + 金额 + 收款进度，一行看完 */
.pd-facts {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding: 10px 0 9px;
  border-bottom: 1px solid var(--bd2);
}
.pd-amt {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-left: 2px;
}
.pd-amt b {
  font-size: 13.5px;
  font-variant-numeric: tabular-nums;
}
.pd-pct {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 120px;
  max-width: 170px;
  flex: 1;
}
.pd-pct .bar {
  min-width: 52px;
}

/* 标签页：形状与 .tl-tab 完全一致，避免两个抽屉的页签长得不一样 */
.pd-tabs {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
  padding: 10px 0 8px;
  border-bottom: 1px solid var(--bd2);
}
.pd-tab {
  border: 0;
  background: transparent;
  padding: 4px 8px;
  border-radius: 7px;
  font-size: 12.5px;
  color: var(--mut);
  cursor: pointer;
}
.pd-tab:hover {
  background: #f4f7fa;
  color: var(--ink);
}
.pd-tab.on {
  background: #eaf2fd;
  color: #1a5fbf;
  font-weight: 600;
}

/* scrollbar-gutter:stable —— 常驻滚动条槽位。
   各 tab 内容长短不一，有的需要纵向滚动条（占 15px）、有的不需要，
   来回切换时内容右边界会在 1332 / 1347 之间跳，看着就是「右边忽然空一块」。
   保留槽位后四个 tab 的内容右边界恒定。 */
.pd-bd {
  flex: 1;
  overflow-y: auto;
  scrollbar-gutter: stable;
  padding: 12px 1px 20px;
}

/* 执行节点时间轴 */
.tl {
  position: relative;
  padding-left: 2px;
}
.tl-node {
  display: flex;
  gap: 10px;
  padding: 0 0 11px;
  position: relative;
}
.tl-node:not(:last-child)::before {
  content: "";
  position: absolute;
  left: 8px;
  top: 20px;
  bottom: 0;
  width: 1.5px;
  background: var(--bd);
}
.tl-node.done:not(:last-child)::before {
  background: #a9d3ba;
}
.tl-mark {
  flex: 0 0 17px;
  width: 17px;
  height: 17px;
  border-radius: 50%;
  margin-top: 2px;
  border: 1.5px solid var(--bd);
  background: var(--card);
  display: grid;
  place-items: center;
  font-size: 9.5px;
  color: #fff;
  position: relative;
  z-index: 1;
  cursor: pointer;
}
.tl-node.done .tl-mark {
  background: var(--ok);
  border-color: var(--ok);
  cursor: default;
}
.tl-node.next .tl-mark {
  border-color: var(--acc);
  box-shadow: 0 0 0 3px rgba(13, 143, 143, 0.12);
}
.tl-body {
  min-width: 0;
  flex: 1;
}
.tl-label {
  font-size: 12.5px;
  font-weight: 500;
  color: var(--ink);
  line-height: 1.5;
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
}
.tl-node:not(.done) .tl-label {
  color: var(--mut);
  font-weight: 400;
}
.tl-body .tiny {
  margin-top: 2px;
}
.tl-undo {
  border: 0;
  background: none;
  color: var(--mut);
  font-size: 11px;
  cursor: pointer;
  padding: 0;
  text-decoration: underline;
  text-underline-offset: 2px;
}
.tl-undo:hover {
  color: var(--dan);
}
.tl-quick {
  margin-top: 6px;
}

/* 单证按钮组 */
.doc-btns {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.doc-btns .el-button {
  width: 100%;
  margin: 0 !important;
}
.doc-btns .wide {
  grid-column: 1 / -1;
}

/* 成本毛利 */
.profit-hd {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  background: #f8fafc;
  border: 1px solid var(--bd2);
  border-radius: 9px;
  padding: 10px 12px;
  margin-bottom: 12px;
}
.profit-hd .lb {
  font-size: 11.5px;
  color: var(--mut);
}
.profit-v {
  font-size: 20px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.3px;
}
.profit-v.pos {
  color: var(--ok);
}
.profit-v.neg {
  color: var(--dan);
}
.profit-v.unknown {
  color: var(--mut);
  font-size: 13px;
  font-weight: 500;
  letter-spacing: 0;
}
.cost-row {
  display: grid;
  grid-template-columns: 1fr 112px;
  gap: 9px;
  align-items: center;
  padding: 5px 0;
  border-bottom: 1px dashed var(--bd2);
}
.cost-row:last-of-type {
  border-bottom: 0;
}
/* 输入框宽度交给栅格，别再写死 150px —— 写死会撑破 112px 的列，
   连累整个 .pd-bd 横向溢出（曾把抽屉右侧 padding 挤掉）。 */
.cost-in {
  width: 100%;
  min-width: 0;
}
.cost-in :deep(.el-input__inner) {
  text-align: right;
}
.cost-l {
  font-size: 12.5px;
  color: #3d4a58;
  display: flex;
  align-items: center;
  gap: 6px;
}
.cost-l span {
  font-size: 11px;
  color: var(--mut);
}

/* 附件列表 */
.file-row {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 7px 0;
  border-bottom: 1px dashed var(--bd2);
  font-size: 12.5px;
}
.file-row:last-child {
  border-bottom: 0;
}
.file-ic {
  flex: 0 0 24px;
  width: 24px;
  height: 24px;
  border-radius: 6px;
  background: #f1f4f7;
  display: grid;
  place-items: center;
  font-size: 11px;
  color: #5d6773;
}
.file-n {
  min-width: 0;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--pri);
}
.file-n:hover {
  text-decoration: underline;
  text-underline-offset: 2px;
}

@media (max-width: 760px) {
  .pd-facts {
    gap: 6px;
  }
  .pd-pct {
    max-width: none;
    width: 100%;
    order: 9;
  }
  .doc-btns {
    grid-template-columns: 1fr;
  }
  .cost-row {
    grid-template-columns: 1fr 96px;
  }
}
/* 窄屏时抽屉可能被内容 min-width 顶出视口（375px 上会溢出 18px），
   这里强制收口，并允许内部元素压缩换行。 */
@media (max-width: 560px) {
  .pd {
    min-width: 0;
    max-width: 100%;
  }
  .pd-hd,
  .pd-facts,
  .pd-tabs,
  .pd-bd {
    min-width: 0;
    max-width: 100%;
  }
  .pd-name {
    font-size: 15px;
    word-break: break-all;
  }
  .pd-sub {
    font-size: 11.5px;
  }
  .pd-tabs {
    gap: 2px;
  }
  .pd-tab {
    padding: 4px 6px;
    font-size: 12px;
  }
  .pd-amt {
    flex-wrap: wrap;
    gap: 4px 8px;
  }
  .cost-row {
    grid-template-columns: 1fr 84px;
    gap: 6px;
  }
  .file-row {
    flex-wrap: wrap;
    gap: 6px;
  }
  .tl-node {
    gap: 8px;
  }
}
</style>
