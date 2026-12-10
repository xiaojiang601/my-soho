<script setup>
/**
 * 顶部栏：页面标题 + 全局搜索入口 + 待办角标 + 操作人 + 账号。
 *
 * 顶栏只放「随时要用的东西」：搜索（⌘K）、待办、身份切换。
 * 通知权限的申请按钮放在待办页里，不在顶栏骚扰用户。
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { routeByName } from '../../router/routes.js';
import { route, navigate } from '../../router/nav.js';
import { store, loadState } from '../../stores/app.js';
import { auth } from '../../stores/auth.js';
import { signOut } from '../../stores/session.js';
import { updateSettings } from '../../api/settings.js';
import { toast } from '../../utils/dialog.js';
import GlobalSearch from './GlobalSearch.vue';

const title = computed(() => routeByName[route.name]?.label || '');
const subtitle = computed(() => routeByName[route.name]?.subtitle || '');

const showSearch = ref(false);
const isMac = computed(() => /Mac|iPhone|iPad/.test(navigator.platform || ''));

const todoBad = computed(() => store.todoCounts?.bad || 0);
const todoWarn = computed(() => store.todoCounts?.warn || 0);
const todoTotal = computed(() => store.todoCounts?.total || 0);

function onKeydown(e) {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    showSearch.value = true;
  }
}

async function changeOwner(owner) {
  if (!owner || owner === store.state.owner) return;
  try {
    store.state.owner = owner;
    await updateSettings({ owner });
    toast('已切换操作人：' + owner, 'ok');
  } catch (err) {
    toast(err.message, 'error');
    await loadState().catch(() => {});
  }
}

async function doLogout() {
  await signOut();
}

onMounted(() => window.addEventListener('keydown', onKeydown));
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown));
</script>

<template>
  <header class="topbar">
    <div class="tb-title">
      <h1>{{ title }}</h1>
      <div class="sub">{{ subtitle }}</div>
    </div>

    <div class="tb-actions">
      <button class="search-btn" type="button" @click="showSearch = true">
        <span class="search-btn-ic">⌕</span>
        <span class="search-btn-t">搜索客户、PI、报价、消息</span>
        <kbd>{{ isMac ? '⌘' : 'Ctrl' }} K</kbd>
      </button>

      <button
        class="todo-btn" type="button"
        :class="{ hot: todoBad > 0 }"
        :title="`待办 ${todoTotal} 条 · 其中 ${todoBad} 条紧急`"
        @click="navigate('todos')"
      >
        <span class="todo-ic">☑</span>
        待办
        <span v-if="todoBad" class="todo-count bad">{{ todoBad }}</span>
        <span v-else-if="todoWarn" class="todo-count warn">{{ todoWarn }}</span>
      </button>

      <span class="who-label">操作人</span>
      <el-select :model-value="store.state.owner" style="width:110px" @change="changeOwner">
        <el-option v-for="o in store.state.owners" :key="o" :label="o" :value="o" />
      </el-select>
      <span class="who-user" :title="'登录账号：' + auth.user">{{ auth.user || '—' }}</span>
      <el-button text class="logout-btn" title="退出登录" @click="doLogout">退出</el-button>
    </div>

    <GlobalSearch v-if="showSearch" @close="showSearch = false" />
  </header>
</template>
