/**
 * 会话编排：把「登录态」和「业务数据」黏起来。
 *
 * 只在启动时给 api 层注入 token 读取方式与 401 处理器，
 * 上层组件不直接关心这些细节。
 */

import { configureHttp } from '../api/http.js';
import { fetchAuthStatus, login as apiLogin, logout as apiLogout } from '../api/auth.js';
import { auth, setToken, resetAuth } from './auth.js';
import { resetAppData } from './app.js';

/** 登录失效：清 token + 清账号信息 + 丢掉业务数据，界面自然回到登录页 */
function handleUnauthorized() {
  setToken('');
  resetAuth({ expired: true });
  resetAppData();
}

configureHttp({ getToken: () => auth.token, onUnauthorized: handleUnauthorized });

/** 询问服务端当前 token 是否有效；失败一律当未登录处理，不抛错打断启动 */
export async function checkSession() {
  try {
    const data = await fetchAuthStatus();
    auth.checked = true;
    auth.user = data.username || '';
    auth.defaultPassword = !!data.defaultPassword;
    return data;
  } catch {
    auth.checked = true;
    return { authenticated: false, username: '' };
  }
}

export async function signIn(username, password) {
  const data = await apiLogin(username, password);
  setToken(data.token);
  auth.user = data.username;
  auth.defaultPassword = !!data.defaultPassword;
  auth.expired = false;
  auth.checked = true;
  return data;
}

export async function signOut() {
  try { await apiLogout(); } catch { /* 服务端已失效也无所谓 */ }
  setToken('');
  resetAuth();
  resetAppData();
}

/** 本地 token 服务端不认（如服务重启后内存会话丢失）：直接清掉回登录页 */
export function discardSession() {
  setToken('');
  resetAuth();
  resetAppData();
}
