/** AI 邮件：场景列表与草稿生成 */

import { http } from './http.js';

export const listAiScenes = () => http.get('/ai/scenes');

/** scene + 客户上下文 → 邮件草稿（未配置模型时服务端退化为结构化模板） */
export const draftAiEmail = ({ scene, customerId, lang, tone, extra }) =>
  http.post('/ai/draft', { scene, customerId, lang, tone, extra });
