/** 业务看板：KPI、风险提醒、月度收汇、阶段分布、今日待跟进 */

import { http } from './http.js';

export const fetchDashboard = () => http.get('/dashboard');
