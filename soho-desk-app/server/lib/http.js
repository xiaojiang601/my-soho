/** 统一响应格式：{ ok, data } / { ok:false, error } */

export function ok(res, data) {
  res.json({ ok: true, data });
}

export function fail(res, code, message) {
  res.status(code).json({ ok: false, error: message });
}

/** 把 async 处理函数里的异常统一转成 500，不必每个路由都写 try/catch */
export const wrap = (fn) => (req, res) =>
  Promise.resolve(fn(req, res)).catch((e) => {
    console.error('[api]', e);
    fail(res, 500, e.message || '服务端错误');
  });
