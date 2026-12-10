/** 全局搜索 */

import { http } from './http.js';

/** @param {string} q 支持 c:客户 p:PI q:报价 m:消息 前缀 */
export const search = (q) => http.get('/search?q=' + encodeURIComponent(q));
