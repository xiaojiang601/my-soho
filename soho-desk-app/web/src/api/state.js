/** 全量业务状态（客户、PI、报价、设置、环境信息） */

import { http } from './http.js';

export const fetchState = () => http.get('/state');
