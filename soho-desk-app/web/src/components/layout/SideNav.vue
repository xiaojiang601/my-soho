<script setup>
/**
 * 左侧导航栏：品牌、菜单、实时推送状态、折叠按钮。
 * 折叠状态与 ⌘/Ctrl+B 快捷键由 useSidebar 自己管理，外部只负责布局。
 */
import { computed } from 'vue';
import { routes } from '../../router/routes.js';
import { route, navigate } from '../../router/nav.js';
import { store, loadInbox } from '../../stores/app.js';
import { auth } from '../../stores/auth.js';
import { useSidebar } from '../../composables/useSidebar.js';
import BrandLogo from '../common/BrandLogo.vue';

const { collapsed, sideCollapsed, toggle } = useSidebar({ enabled: () => !!auth.token });

const unread = computed(() => store.inbox.reduce((s, c) => s + (c.unread || 0), 0));
// 'unread' → 未回复会话数；'todo' → 待办中心未读项（含 bad/warn）
const badgeOf = (r) => {
  if (r.badge === 'unread') return unread.value;
  if (r.badge === 'todo') return store.todoCounts?.total || 0;
  return 0;
};
const todoBad = computed(() => store.todoCounts?.bad || 0);

// 存储信息来自 settings.storage（store.info()），后端未就绪时回退到 SQLite 文案
const storageText = computed(() => {
  const s = store.settings?.storage;
  if (!s) return '本地 SQLite 存储';
  const kb = s.size ? Math.max(1, Math.round(s.size / 1024)) : 0;
  return `SQLite · ${kb ? kb + ' KB' : '空库'} · r${s.revision || 0}`;
});

function go(name) {
  navigate(name);
  if (name === 'inbox') loadInbox().catch(() => {});
}
</script>

<template>
  <aside class="side" :class="{ collapsed: sideCollapsed }">
    <div class="brand">
      <BrandLogo variant="mark" :height="26" />
      <div class="brand-txt">
        <div class="nm">SOHO 外贸工作台</div>
        <div class="sb">Trade Pilot Desk v2</div>
      </div>
    </div>

    <nav class="nav">
      <button
        v-for="r in routes" :key="r.name"
        class="nav-item" :class="{ active: route.name === r.name }"
        :title="sideCollapsed ? r.label : ''"
        @click="go(r.name)"
      >
        <span class="ic">{{ r.icon }}</span>
        <span class="lbl">{{ r.label }}</span>
        <span
          v-if="badgeOf(r)" class="pill-count"
          :class="{ 'is-warn': r.badge === 'todo' && !todoBad }"
        >{{ badgeOf(r) }}</span>
      </button>
    </nav>

    <div class="foot">
      <div class="dot-line" style="margin-bottom:6px">
        <i class="dot" :class="store.sseConnected ? 'd-ok' : 'd-off'"></i>
        {{ store.sseConnected ? '实时推送已连接' : '实时推送未连接' }}
      </div>
      {{ storageText }}
    </div>

    <div class="side-bottom">
      <button
        class="collapse-btn" type="button"
        :title="sideCollapsed ? '展开菜单（⌘B）' : '收起菜单（⌘B）'"
        @click="toggle"
      >
        <span class="cb-ic">{{ sideCollapsed ? '›' : '‹' }}</span>
        <span v-if="!sideCollapsed" class="cb-txt">收起菜单</span>
      </button>
    </div>
  </aside>
</template>
