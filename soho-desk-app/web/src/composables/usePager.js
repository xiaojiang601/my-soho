/** 前端分页：数据全量在 store 里，分页只切视图，不发请求 */

import { computed, ref, watch } from 'vue';
import { PAGE_SIZES } from '../utils/constants.js';

/**
 * @param {import('vue').Ref<Array>} source 已筛选/排序好的列表（computed）
 * @param {number} size 每页条数，默认 20
 */
export function usePager(source, size = 20) {
  const page = ref(1);
  const pageSize = ref(size);

  const total = computed(() => (source.value || []).length);
  const pages = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)));

  /** 当前页数据；数据被删到当前页不存在时自动收敛到最后一页，不会出现空白页 */
  const paged = computed(() => {
    const rows = source.value || [];
    const max = Math.max(1, Math.ceil(rows.length / pageSize.value));
    const p = Math.min(Math.max(1, page.value), max);
    const start = (p - 1) * pageSize.value;
    return rows.slice(start, start + pageSize.value);
  });

  /** 筛选条件变化时回到第 1 页 */
  const reset = () => { page.value = 1; };

  /** 分页条上的「第 x–y / n 条」 */
  const range = computed(() => {
    if (!total.value) return '0 条';
    const p = Math.min(Math.max(1, page.value), pages.value);
    const start = (p - 1) * pageSize.value + 1;
    const end = Math.min(total.value, p * pageSize.value);
    return `${start}–${end} / ${total.value}`;
  });

  watch(pageSize, () => { page.value = 1; });
  watch(pages, (max) => { if (page.value > max) page.value = max; });

  return { page, pageSize, total, pages, paged, range, reset };
}

export { PAGE_SIZES };
