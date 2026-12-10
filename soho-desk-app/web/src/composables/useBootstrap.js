/**
 * 应用启动引导：校验 token → 拉全量数据 → 连实时推送。
 * 把这段状态机从 App.vue 抽出来，页面组件只管渲染。
 */

import { onMounted, ref, watch } from 'vue';
import { auth } from '../stores/auth.js';
import {
  store, loadState, loadDashboard, loadInbox, loadTodos, connectSSE, resetAppData,
  startTodoPolling, stopTodoPolling,
} from '../stores/app.js';
import { checkSession, discardSession } from '../stores/session.js';
import { initRoute, startRouteSync } from '../router/nav.js';

export function useBootstrap() {
  const booting = ref(true);
  const bootError = ref('');

  async function loadAll() {
    bootError.value = '';
    try {
      await Promise.all([loadState(), loadDashboard(), loadInbox(), loadTodos()]);
      connectSSE();
      startTodoPolling();
    } catch (err) {
      if (err.status === 401) return;          // 401 已由 session 层退回登录页
      bootError.value = '加载失败：' + err.message;
    }
  }

  /** token 从无到有 = 刚登录成功，重新拉数据进入系统 */
  watch(() => auth.token, (t, old) => {
    if (t && t !== old) { booting.value = false; loadAll(); }
  });

  onMounted(async () => {
    initRoute();
    startRouteSync();
    const st = await checkSession();
    if (st.authenticated) {
      await loadAll();
    } else if (auth.token) {
      discardSession();                        // 服务端不认这个 token，回登录页
    }
    booting.value = false;
  });

  async function retry() { await loadAll(); }

  async function logoutLocal() {
    stopTodoPolling();
    resetAppData();
    store.ready = false;
  }

  return { booting, bootError, retry, loadAll, logoutLocal };
}
