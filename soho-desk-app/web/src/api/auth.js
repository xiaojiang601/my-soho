/** 登录 / 会话 / 改密 */

import { http } from './http.js';

/** 当前 token 是否有效（未登录时服务端返回 authenticated:false，不抛错） */
export const fetchAuthStatus = () => http.get('/auth/status');

export const login = (username, password) => http.post('/auth/login', { username, password });

export const logout = () => http.post('/auth/logout', {});

export const fetchMe = () => http.get('/auth/me');

export const changePassword = (oldPassword, newPassword) =>
  http.post('/auth/change-password', { oldPassword, newPassword });
