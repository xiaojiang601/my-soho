/**
 * HTTP 客户端：只负责「发请求 / 解析响应 / 统一错误」。
 *
 * 不读全局状态、不跳路由、不弹提示 —— token 与「401 该怎么处理」由上层注入，
 * 这样 api 层可以被任何调用方复用，也不会和 store / router 互相依赖。
 */

let getToken = () => '';
let onUnauthorized = () => {};

/** 由 stores/session.js 在启动时注入 */
export function configureHttp({ getToken: tokenGetter, onUnauthorized: handler } = {}) {
  if (typeof tokenGetter === 'function') getToken = tokenGetter;
  if (typeof handler === 'function') onUnauthorized = handler;
}

export async function request(path, { method = 'GET', body } = {}) {
  const headers = {};
  const multipart = body instanceof FormData;
  if (body && !multipart) headers['Content-Type'] = 'application/json';
  const token = getToken();
  if (token) headers.Authorization = 'Bearer ' + token;

  const res = await fetch('/api' + path, {
    method,
    headers: Object.keys(headers).length ? headers : undefined,
    body: multipart ? body : body ? JSON.stringify(body) : undefined,
  });

  let json = {};
  try { json = await res.json(); } catch { /* 空响应或非 JSON */ }

  if (res.status === 401 && path !== '/auth/login') {
    onUnauthorized();
    const err = new Error(json.error || '登录已失效，请重新登录');
    err.status = 401;
    throw err;
  }
  if (!res.ok || json.ok === false) {
    const err = new Error(json.error || `请求失败（HTTP ${res.status}）`);
    err.status = res.status;
    throw err;
  }
  return json.data;
}

export const http = {
  get: (path) => request(path),
  post: (path, body = {}) => request(path, { method: 'POST', body }),
  put: (path, body = {}) => request(path, { method: 'PUT', body }),
  del: (path) => request(path, { method: 'DELETE' }),
};

/** 当前 token（iframe 预览这类带不了请求头的场景要用） */
export const authToken = () => getToken();

/** 从 Content-Disposition 里取文件名，优先 filename*（含中文/空格时的标准写法） */
function filenameOf(header) {
  const h = String(header || '');
  const star = h.match(/filename\*=UTF-8''([^;]+)/i);
  if (star) {
    try { return decodeURIComponent(star[1].trim()); } catch { /* 落到下面 */ }
  }
  const plain = h.match(/filename="?([^";]+)"?/i);
  return plain ? plain[1].trim() : '';
}

/**
 * 下载二进制（PDF 等）：成功后返回 { blob, filename }，交给调用方决定存到哪。
 * 失败时服务端会回 JSON 错误体，这里解析出来当异常信息抛，而不是给用户一个坏文件。
 */
export async function requestBlob(path) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = 'Bearer ' + token;

  const res = await fetch('/api' + path, { headers });

  if (res.status === 401) {
    onUnauthorized();
    const err = new Error('登录已失效，请重新登录');
    err.status = 401;
    throw err;
  }
  if (!res.ok) {
    let message = `导出失败（HTTP ${res.status}）`;
    try {
      const j = await res.json();
      if (j?.error) message = j.error;
    } catch { /* 非 JSON 响应，保留默认文案 */ }
    const err = new Error(message);
    err.status = res.status;
    throw err;
  }

  const blob = await res.blob();
  // 单据类接口会回 x-doc-* 头（实际语种 / 文案降级说明），有就带出去给页面提示
  const note = res.headers.get('x-doc-note');
  return {
    blob,
    filename: filenameOf(res.headers.get('Content-Disposition')),
    meta: {
      lang: res.headers.get('x-doc-lang') || '',
      note: note ? (() => { try { return decodeURIComponent(note); } catch { return note; } })() : '',
    },
  };
}
