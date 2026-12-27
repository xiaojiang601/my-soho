import { defineAsyncComponent } from 'vue';
import { siteEnabled, sitePages } from './site.js';
/**
 * 路由表：视图组件 + 侧栏导航项 + 页头文案。
 * 新增页面只需在这里加一条，侧栏与页头会自动出现。
 */

import Dashboard from '../views/Dashboard.vue';
import Todos from '../views/Todos.vue';
import Customers from '../views/Customers.vue';
import Orders from '../views/Orders.vue';
import Quotes from '../views/Quotes.vue';
import Inbox from '../views/Inbox.vue';
import Settings from '../views/Settings.vue';

export const routes = [
  {
    name: 'dash',
    label: '业务看板',
    icon: '◧',
    component: Dashboard,
    subtitle: '今日待办、在手订单、毛利与应收账龄',
  },
  {
    name: 'todos',
    label: '待办中心',
    icon: '☑',
    component: Todos,
    subtitle: '跟进 / 交期 / 收款 / 报价 / 消息，五源合一',
    badge: 'todo',
  },
  {
    name: 'crm',
    label: '客户跟进',
    icon: '◎',
    component: Customers,
    subtitle: '四阶段流转 · 时区对齐 · 下次跟进日',
  },
  {
    name: 'pi',
    label: 'PI 与收汇',
    icon: '▤',
    component: Orders,
    subtitle: '执行节点、CI/装箱单、成本毛利与收汇',
  },
  {
    name: 'quote',
    label: '报价与汇率',
    icon: '⇄',
    component: Quotes,
    subtitle: '人民币底价 ↔ 外币报价双向折算',
  },
  {
    name: 'inbox',
    label: '收件箱',
    icon: '▣',
    component: Inbox,
    subtitle: 'WhatsApp / Messenger 会话与实时翻译',
    badge: 'unread',
  },
  ...(siteEnabled ? [{
    name: 'site',
    label: '独立站',
    children: sitePages,
    icon: '◉',
    component: defineAsyncComponent(() => import('../views/Site.vue')),
    subtitle: '寰宇国际 · 产品与内容、询盘跟进、审核发布',
  }] : []),
  {
    name: 'settings',
    label: '设置与备份',
    icon: '⚙',
    component: Settings,
    subtitle: '操作人、汇率、翻译服务与渠道凭证',
  },
];

export const routeByName = Object.fromEntries(routes.map((r) => [r.name, r]));

if (siteEnabled) {
  const component = routeByName.site.component;
  for (const page of sitePages) routeByName[page.name] = {...page, component};
}

if (siteEnabled) {
  const operations = defineAsyncComponent(() => import('../views/SiteOps.vue'));
  for (const name of ['site-workbench','site-types','site-series','site-attributes','site-seo']) {
    routeByName[name].component = operations;
  }
}

if (siteEnabled) routeByName['site-search'].component = defineAsyncComponent(() => import('../views/SiteSearch.vue'));
