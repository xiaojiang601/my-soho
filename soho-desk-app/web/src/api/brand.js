/**
 * 公司 logo：读、换、还原。
 *
 * 图片本身走公开的 GET /api/brand/logo（登录页也要显示），所以这里只管写操作；
 * 读取地址用 brandLogoUrl() 拼，带上版本号避免换图后浏览器还用着老缓存。
 */

import { http } from './http.js';

/** 横版 logo 的地址；version 变化即刷新缓存 */
export const brandLogoUrl = (version = '') => `/api/brand/logo${version ? `?v=${version}` : ''}`;

/** 方形标记（侧栏收起态、浏览器图标），跟随内置资源 */
export const brandMarkUrl = () => '/api/brand/logo-mark';

/** 上传替换：dataUrl 由页面把本地图片读成 base64 后传上来 */
export const uploadBrandLogo = (dataUrl) => http.put('/brand/logo', { dataUrl });

/** 还原成内置 logo */
export const resetBrandLogo = () => http.del('/brand/logo');
