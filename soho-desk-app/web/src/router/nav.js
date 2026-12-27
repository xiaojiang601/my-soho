/**
 * 极简 hash 路由（只有 6 个页面，不值当引入 vue-router）。
 *
 * 这里只管「当前是哪个页面」以及「怎么切」，
 * 不 import 任何视图组件，避免 views ↔ router 的循环依赖。
 */

import { reactive } from 'vue';

/** 允许的路由名（与 routes.js 的 key 一致） */
import { siteEnabled, sitePages } from './site.js';
export const ROUTE_NAMES = ['dash', 'todos', 'crm', 'pi', 'quote', 'inbox', ...(siteEnabled ? sitePages.map(p=>p.name) : []), 'settings'];

export const route = reactive({
  name: 'dash',
  /**
   * 一次性跳转参数，例如从收件箱跳客户跟进时带上 customerId。
   * 目标页面用 takeFocus() 取一次即清空，避免二次进入时重复触发。
   */
  focus: null,
});

const isKnown = (name) => ROUTE_NAMES.includes(name);

export function navigate(name, { focus = null } = {}) {
  if (!isKnown(name)) return;
  route.name = name;
  route.focus = focus;
  const hash = '#' + name;
  if (location.hash !== hash) history.replaceState(null, '', hash);
}

/** 取出并清空跳转参数——只消费一次 */
export function takeFocus() {
  const f = route.focus;
  route.focus = null;
  return f;
}

/** 从地址栏 hash 恢复当前页面（首次进入 / 分享链接） */
export function initRoute() {
  const h = location.hash.slice(1);
  if (isKnown(h)) route.name = h;
}

/** 浏览器前进后退时同步 */
export function startRouteSync() {
  window.addEventListener('hashchange', () => {
    const h = location.hash.slice(1);
    if (isKnown(h)) route.name = h;
  });
}
