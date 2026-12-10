<script setup>
/**
 * 存储信息：让用户知道数据在哪、多大、能不能回滚。
 *
 * v2.1 起业务数据从 data/db.json 换到了 SQLite（data/db.sqlite），
 * 这里只做只读展示 —— 备份 / 恢复仍然走「备份与恢复」卡片，避免两处都能写导致口径不一。
 */
import { computed } from 'vue';
import { store } from '../../stores/app.js';
import { fmtNum } from '../../utils/format.js';

const s = computed(() => store.state.settings.storage || {});

const sizeText = computed(() => {
  const b = s.value.size || 0;
  if (!b) return '空库';
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / 1024 / 1024).toFixed(2)} MB`;
});

const COLL_LABELS = {
  customers: '客户', pis: 'PI', quotes: '报价', conversations: '会话',
  messages: '消息', tasks: '跟进记录', attachments: '附件',
};
const counts = computed(() => Object.entries(s.value.counts || {}));
</script>

<template>
  <div class="card">
    <div class="hd">
      <h3>数据存储</h3>
      <span class="hint">SQLite 单文件，可直接拷走</span>
    </div>
    <div class="bd">
      <div class="store-grid" style="margin-bottom:10px">
        <div class="store-cell">
          <div class="k">存储引擎</div>
          <div class="v" style="font-size:13px">SQLite</div>
        </div>
        <div class="store-cell">
          <div class="k">文件大小</div>
          <div class="v">{{ sizeText }}</div>
        </div>
        <div class="store-cell">
          <div class="k">数据版本</div>
          <div class="v">rev {{ s.revision ?? '—' }}</div>
        </div>
        <div class="store-cell">
          <div class="k">可回滚版本</div>
          <div class="v">最近 50 次</div>
        </div>
      </div>

      <div class="store-path" style="margin-bottom:10px">
        文件：<code>{{ s.file || 'data/db.sqlite' }}</code>
      </div>

      <div v-if="counts.length" class="rowline" style="flex-wrap:wrap;gap:6px">
        <span v-for="[k, n] in counts" :key="k" class="pill">
          {{ COLL_LABELS[k] || k }} <b class="num">{{ fmtNum(n) }}</b>
        </span>
      </div>

      <div class="note" style="margin-top:11px">
        每次保存都会整库落盘并留一份历史版本（保留最近 50 次），写入在单个事务里完成，
        断电或进程被杀不会留下半条数据。<b>直接复制上方这个文件</b>就等于完整备份；
        业务数据不再依赖 <code>db.json</code>，旧文件在首次启动时已自动导入并改名为
        <code>db.json.imported-时间戳</code>，确认无误后可自行删除。
      </div>
    </div>
  </div>
</template>
