/** 侧栏折叠：手动开关 + 记忆 + ⌘/Ctrl+B 快捷键，窄屏下强制展开 */

import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useNarrow } from './useMediaQuery.js';

const STORAGE_KEY = 'soho_side';

export function useSidebar({ enabled = () => true } = {}) {
  const narrow = useNarrow(860);

  const collapsed = ref((() => {
    try { return localStorage.getItem(STORAGE_KEY) === '1'; } catch { return false; }
  })());

  /** 窄屏不做折叠，否则内容区只剩一条图标带 */
  const sideCollapsed = computed(() => collapsed.value && !narrow.value);

  function toggle() {
    collapsed.value = !collapsed.value;
    try { localStorage.setItem(STORAGE_KEY, collapsed.value ? '1' : '0'); } catch { /* ignore */ }
  }

  /** 在输入框里打字时不抢键；未登录也不响应 */
  function onKeydown(e) {
    if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
    if (String(e.key).toLowerCase() !== 'b') return;
    if (!enabled()) return;
    e.preventDefault();
    toggle();
  }

  onMounted(() => window.addEventListener('keydown', onKeydown));
  onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown));

  return { narrow, collapsed, sideCollapsed, toggle };
}
