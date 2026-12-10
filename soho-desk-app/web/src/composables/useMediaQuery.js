/** 响应式媒体查询：表格在窄屏下取消固定列、隐藏次要列 */

import { onBeforeUnmount, onMounted, ref } from 'vue';

export function useMediaQuery(query) {
  const mq = window.matchMedia(query);
  const matches = ref(mq.matches);
  const onChange = (e) => { matches.value = e.matches; };
  onMounted(() => mq.addEventListener('change', onChange));
  onBeforeUnmount(() => mq.removeEventListener('change', onChange));
  matches.value = mq.matches;
  return matches;
}

/** 常用的窄屏判断，和 CSS 断点保持一致 */
export const useNarrow = (width = 900) => useMediaQuery(`(max-width: ${width}px)`);
