/** 登录态：token 持久化 + 当前账号信息（只存状态，不发请求） */

import { reactive } from 'vue';

const TOKEN_KEY = 'soho_token';

const readToken = () => {
  try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; }
};

export const auth = reactive({
  token: readToken(),
  user: '',
  checked: false,
  defaultPassword: false,
  expired: false,
});

/** 写入 / 清除 token（空字符串即清除） */
export function setToken(token) {
  const next = token || '';
  auth.token = next;
  try {
    if (next) localStorage.setItem(TOKEN_KEY, next);
    else localStorage.removeItem(TOKEN_KEY);
  } catch { /* 隐私模式忽略 */ }
}

/** 清空当前账号信息；expired=true 表示「登录已失效」而非主动退出 */
export function resetAuth({ expired = false } = {}) {
  auth.user = '';
  auth.checked = true;
  auth.defaultPassword = false;
  auth.expired = expired;
}
