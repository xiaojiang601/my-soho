<script setup>
/** 报价与汇率：折算器 + 汇率表 + 报价记录（含有效期倒计时、报价单 PDF 预览） */
import { computed, ref } from 'vue';
import PriceCalculator from '../components/quotes/PriceCalculator.vue';
import RateTable from '../components/quotes/RateTable.vue';
import SaveQuoteModal from '../components/quotes/SaveQuoteModal.vue';
import QuoteSheetModal from '../components/quotes/QuoteSheetModal.vue';
import PagePager from '../components/common/PagePager.vue';
import { store, loadState } from '../stores/app.js';
import { deleteQuote } from '../api/quotes.js';
import { toast, confirmDelete } from '../utils/dialog.js';
import { usePager } from '../composables/usePager.js';
import { useNarrow } from '../composables/useMediaQuery.js';
import { todayStr, diffDays } from '../utils/date.js';
import { money, fmtNum } from '../utils/format.js';
import { tagType } from '../utils/status.js';
import { countryLabel } from '../utils/geo.js';

const showSave = ref(false);
const draft = ref(null);
const editing = ref(null);
const sheetQuote = ref(null);
const kw = ref('');
const custFilter = ref('');

const custName = (id) => {
  const c = store.state.customers.find((x) => x.id === id);
  return c?.name || c?.company || '—';
};
const custCountry = (id) => countryLabel(store.state.customers.find((c) => c.id === id)?.country);
/** 关键词同时匹配单号 / 客户名 / 公司 / 产品 / 国家，客户下拉为精确筛选 */
const filteredQuotes = computed(() => {
  const k = kw.value.trim().toLowerCase();
  return store.state.quotes.filter((q) => {
    if (custFilter.value && q.custId !== custFilter.value) return false;
    if (!k) return true;
    const c = store.state.customers.find((x) => x.id === q.custId);
    const text = [q.no, custName(q.custId), c?.company, c?.country, q.product,
      (q.items || []).map((i) => i.d).join(' '), q.notes].filter(Boolean).join(' ').toLowerCase();
    return text.includes(k);
  });
});
const sortedQuotes = computed(() => filteredQuotes.value.slice().sort((a, b) => String(b.date).localeCompare(String(a.date))));
const { page, pageSize, total, paged, range } = usePager(sortedQuotes);
const narrow = useNarrow(900);

/** 有效期倒计时：过期红、剩余 5 天内橙、其余绿 */
const validity = (q) => {
  const left = q.valid - diffDays(q.date, todayStr());
  if (left < 0) return { cls: 'b-red', text: `已过期 ${-left} 天` };
  if (left <= 5) return { cls: 'b-amber', text: `剩 ${left} 天` };
  return { cls: 'b-green', text: `剩 ${left} 天` };
};

/** 明细行数 >1 时在列表里给个缩略提示 */
const itemSummary = (q) => {
  const items = q.items || [];
  if (items.length <= 1) return items[0]?.d || q.product || '—';
  return `${items[0].d} 等 ${items.length} 项`;
};
const itemQty = (q) => (q.items || []).reduce((s, i) => s + (Number(i.q) || 0), 0);

function openSave(snapshot) {
  editing.value = null;
  draft.value = snapshot;
  showSave.value = true;
}
function openEdit(q) {
  editing.value = q;
  draft.value = {};
  showSave.value = true;
}
function openSheet(q) { sheetQuote.value = q; }

async function removeQuote(q) {
  if (!(await confirmDelete(`删除报价「${q.no || q.product}」？`))) return;
  try {
    await deleteQuote(q.id);
    await loadState();
    toast('已删除', 'ok');
  } catch (e) { toast(e.message, 'error'); }
}
</script>

<template>
  <div class="wrap">
    <div class="grid g2" style="margin-bottom:12px">
      <PriceCalculator @save="openSave" />
      <RateTable />
    </div>

    <div class="toolbar">
      <el-input v-model="kw" placeholder="搜索单号 / 客户 / 产品 / 国家" clearable style="width:260px" />
      <el-select v-model="custFilter" placeholder="全部客户" clearable style="width:170px">
        <el-option v-for="c in store.state.customers" :key="c.id" :label="c.name || c.company" :value="c.id" />
      </el-select>
      <span class="tiny">筛选后 {{ total }} 条</span>
    </div>

    <div class="card">
      <div class="hd"><h3>报价记录</h3><span class="hint">共 {{ total }} 条 · 含有效期倒计时与报价单 PDF 预览</span></div>
      <div class="bd tbl-bd">
        <el-table :data="paged" class="tbl" row-key="id">
          <el-table-column label="单号" width="136">
            <template #default="{ row: q }"><span class="num mini">{{ q.no || '—' }}</span></template>
          </el-table-column>

          <el-table-column label="客户" min-width="140">
            <template #default="{ row: q }">
              {{ custName(q.custId) }}
              <div class="tiny">{{ custCountry(q.custId) || '—' }}</div>
            </template>
          </el-table-column>

          <el-table-column label="产品" min-width="160">
            <template #default="{ row: q }">
              {{ itemSummary(q) }}
              <div class="tiny">共 {{ itemQty(q) }} 件</div>
            </template>
          </el-table-column>

          <el-table-column label="报价" width="176" align="right">
            <template #default="{ row: q }">
              <div class="num">{{ money(q.price, q.cur) }}</div>
              <div class="tiny">底价 ¥{{ fmtNum(q.cnyBase) }} · 汇率 {{ q.rate }}</div>
            </template>
          </el-table-column>

          <el-table-column label="报价日" width="160">
            <template #default="{ row: q }"><span class="num">{{ q.date }}</span></template>
          </el-table-column>

          <el-table-column label="有效期" width="104">
            <template #default="{ row: q }">
              <el-tag :type="tagType(validity(q).cls)">{{ validity(q).text }}</el-tag>
            </template>
          </el-table-column>

          <el-table-column label="操作" width="246" align="right" :fixed="narrow ? false : 'right'">
            <template #default="{ row: q }">
              <div class="tcell-acts">
                <el-button size="small" type="primary" plain @click="openSheet(q)">PDF 预览</el-button>
                <el-button size="small" @click="openEdit(q)">编辑</el-button>
                <el-button size="small" type="danger" plain @click="removeQuote(q)">删除</el-button>
              </div>
            </template>
          </el-table-column>

          <template #empty>
            <div class="empty">
              <template v-if="kw || custFilter"><b>没有匹配的报价</b>换个关键词或清空筛选条件试试</template>
              <template v-else><b>还没有报价记录</b>用左侧折算器算出报价后点「留档这条报价」</template>
            </div>
          </template>
        </el-table>
      </div>
      <PagePager
        v-model:page="page" v-model:page-size="pageSize"
        :total="total" :range="range" unit="条"
      />
    </div>

    <div class="note" style="margin-top:12px">
      点「PDF 预览」先在弹窗里核对版式，确认后点「导出 PDF」下载服务端生成的正式文件——弹窗里看到的就是文件本身。
      <b>语言默认按客户国家 / 会话语种自动切换</b>（巴西→葡萄牙语、德国→德语、海湾→阿拉伯语…），也可在弹窗里手动指定。
      条款留空会按该语种带出标准条款。
    </div>

    <SaveQuoteModal
      v-if="showSave" :draft="draft" :quote="editing"
      @close="showSave = false" @saved="showSave = false"
    />
    <QuoteSheetModal v-if="sheetQuote" :quote="sheetQuote" @close="sheetQuote = null" />
  </div>
</template>
