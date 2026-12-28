import { registerSite } from './site.js';
/**
 * 路由装配：注册顺序有讲究 ——
 * 公开的登录接口必须在鉴权中间件之前，Webhook 在鉴权体系之外。
 */

import { registerPublicAuthRoutes, registerAuthRoutes } from '../auth/routes.js';
import { registerStateRoutes } from './state.js';
import { registerDashboardRoutes } from './dashboard.js';
import { registerTodoRoutes } from './todos.js';
import { registerSearchRoutes } from './search.js';
import { registerCustomerRoutes } from './customers.js';
import { registerPiRoutes } from './pis.js';
import { registerMilestoneRoutes } from './milestones.js';
import { registerShipDocRoutes } from './shipdoc.js';
import { registerAttachmentRoutes } from './attachments.js';
import { registerCostRoutes } from './cost.js';
import { registerQuoteRoutes } from './quotes.js';
import { registerPersonalWA } from './personalWA.js';
import { registerInboxRoutes } from './inbox.js';
import { registerSettingsRoutes } from './settings.js';
import { registerAiRoutes } from './ai.js';
import { registerAdminRoutes } from './admin.js';
import { registerBrandPublicRoutes, registerBrandRoutes } from './brand.js';
import { registerWebhookRoutes } from './webhooks.js';

export function registerApiRoutes(app, { requireApiAuth }) {
  // 1) 公开：登录状态 / 登录 / 退出 / 品牌图（登录页要用，且不是敏感信息）
  registerPublicAuthRoutes(app);
  registerBrandPublicRoutes(app);

  // 2) 之后所有 /api 都要 token（SSE 的 token 走 ?token=）
  app.use('/api', requireApiAuth);

  // 3) 需要登录的业务接口
  if (process.env.VITE_SITE_MANAGEMENT_ENABLED !== 'false') registerSite(app);
  registerStateRoutes(app);
  registerAuthRoutes(app);
  registerDashboardRoutes(app);
  registerTodoRoutes(app);
  registerSearchRoutes(app);
  registerCustomerRoutes(app);
  registerPiRoutes(app);
  registerMilestoneRoutes(app);
  registerShipDocRoutes(app);
  registerAttachmentRoutes(app);
  registerCostRoutes(app);
  registerQuoteRoutes(app);
  registerInboxRoutes(app);
  registerPersonalWA(app);
  registerSettingsRoutes(app);
  registerAiRoutes(app);
  registerAdminRoutes(app);
  registerBrandRoutes(app);

  // 4) Meta 回调不走 /api 鉴权，靠签名校验
  registerWebhookRoutes(app);
}
