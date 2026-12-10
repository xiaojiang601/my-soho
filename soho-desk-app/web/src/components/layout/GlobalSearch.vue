<script setup>
/**
 * 全局搜索面板（⌘K / Ctrl+K）。
 *
 * 交互取向：键盘优先——输入即搜、上下键选、回车跳转。
 * 鼠标只是备选，因为查东西的时候手通常已经在键盘上。
 */
import { computed, nextTick, onMounted, onBeforeUnmount, ref, watch } from 'vue';
import { search as apiSearch } from '../../api/search.js';
import { navigate } from '../../router/nav.js';
import { loadTodos } from '../../stores/app.js';

const emit = defineEmits(['close']);

const kw = ref('');
const groups = ref([]);
const loading = ref(false);
const activeIdx = ref(0);
const inputRef = ref(null);
const listRef = ref(null);

/** 拍平后的结果，供键盘上下移动 */
const flat = computed(() => groups.value.flatMap((g) => g.items.map((it) => ({ ...it, group: g.label }))));

const HINTS = [
  { k: 'c:', d: '只搜客户' },
  { k: 'p:', d: '只搜 PI / 订单' },
  { k: 'q:', d: '只搜报价' },
  { k: 'm:', d: '只搜消息' },
];

let timer = null;
watch(kw, (v) => {
  clearTimeout(timer);
  activeIdx.value = 0;
  if (!v.trim()) { groups.value = []; return; }
  // 200ms 防抖：打字时不打断手感，又不会每敲一个字发一次请求
  timer = setTimeout(run, 200);
});

async function run() {
  const q = kw.value.trim();
  if (!q) return;
  loading.value = true;
  try {
    const data = await apiSearch(q);
    groups.value = data.groups;
  } catch {
    groups.value = [];
  } finally {
    loading.value = false;
  }
}

async function pick(item) {
  if (!item) return;
  navigate(item.link.route, { focus: item.link.focus });
  emit('close');
  // 待办/客户都可能在跳转后被改动，重新拉一次角标
  loadTodos().catch(() => {});
}

function move(delta) {
  const n = flat.value.length;
  if (!n) return;
  activeIdx.value = (activeIdx.value + delta + n) % n;
  nextTick(() => {
    const el = listRef.value?.querySelector('.hit.active');
    el?.scrollIntoView({ block: 'nearest' });
  });
}

function onKey(e) {
  if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
  else if (e.key === 'Enter') { e.preventDefault(); pick(flat.value[activeIdx.value]); }
  else if (e.key === 'Escape') { emit('close'); }
}

/** 结果里的 [关键词] 标红 */
function parts(text) {
  const s = String(text || '');
  const m = s.match(/^(.*?)\[([^\]]+)\](.*)$/);
  if (!m) return [{ t: s }];
  return [{ t: m[1] }, { t: m[2], hit: true }, { t: m[3] }];
}

function idxOf(item) {
  return flat.value.findIndex((x) => x.type === item.type && x.id === item.id);
}

onMounted(() => { nextTick(() => inputRef.value?.focus()); });
onBeforeUnmount(() => clearTimeout(timer));
</script>

<template>
  <!-- 必须 Teleport 到 body：
       这个组件挂在 TopBar 里，而 .topbar 有 backdrop-filter:blur(8px)，
       会为内部的 position:fixed 元素创建新的包含块 —— .mask 的 inset:0
       于是相对 topbar 定位而不是视口，实测高度只有 124px（视口 667px），
       遮罩盖不住页面，弹窗底部就露到遮罩外面、被页面内容压住。
       挂到 body 就彻底摆脱 topbar 的包含块。 -->
  <Teleport to="body">
    <div class="mask search-mask" @click.self="emit('close')">
      <div class="dlg wide search-dlg">
        <div class="search-hd">
          <span class="search-ic">⌕</span>
          <input
            ref="inputRef" v-model="kw" type="text" class="search-input"
            placeholder="搜客户 / PI 号 / 报价 / 消息内容…（可用 c: p: q: m: 限定范围）"
            @keydown="onKey"
          />
          <span class="tiny">Esc 关闭</span>
        </div>

        <div ref="listRef" class="search-bd">
          <div v-if="!kw.trim()" class="search-empty">
            <div class="tiny" style="margin-bottom:8px">直接输关键词，或先用前缀限定范围：</div>
            <div class="hint-grid">
              <div v-for="h in HINTS" :key="h.k" class="hint-item">
                <code>{{ h.k }}</code><span>{{ h.d }}</span>
              </div>
            </div>
          </div>

          <div v-else-if="loading && !groups.length" class="search-empty tiny">搜索中…</div>

          <div v-else-if="!groups.length" class="search-empty tiny">
            没找到「{{ kw }}」相关的记录
          </div>

          <template v-else>
            <div v-for="g in groups" :key="g.key" class="hit-group">
              <div class="hit-group-t">{{ g.label }}<span class="tiny"> {{ g.items.length }}</span></div>
              <div
                v-for="it in g.items" :key="it.type + it.id"
                class="hit" :class="{ active: idxOf(it) === activeIdx }"
                @click="pick(it)" @mouseenter="activeIdx = idxOf(it)"
              >
                <div class="hit-main">
                  <div class="hit-t">
                    <span v-for="(p, i) in parts(it.title)" :key="i" :class="{ 'hl': p.hit }">{{ p.t }}</span>
                  </div>
                  <div class="tiny">{{ it.sub }}</div>
                  <div v-if="it.text" class="hit-x tiny">
                    <span v-for="(p, i) in parts(it.text)" :key="i" :class="{ 'hl': p.hit }">{{ p.t }}</span>
                  </div>
                </div>
                <span class="hit-go">↵</span>
              </div>
            </div>
          </template>
        </div>

        <div class="dlg-ft" style="justify-content:space-between">
          <span class="tiny">↑↓ 选择 · ↵ 打开</span>
          <span class="tiny">共 {{ flat.length }} 条结果</span>
        </div>
      </div>
    </div>
  </Teleport>
</template>
