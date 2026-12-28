import {readFile} from 'node:fs/promises';
import {fail,ok} from '../lib/http.js';
import {db} from '../db/index.js';
import {ensureAuth} from '../auth/password.js';
import {SITE_API_BASE,SITE_DESK_KEY} from '../config.js';

const routes = /^(?:search-report|templates|entries|languages|logs|inquiries(?:\/[\w-]+)?|files(?:\/[\w-]+)?|(?:archive|history)\/[\w-]+|(?:draft|workflow)\/[\w-]+\/[\w-]+|ai(?:\/jobs|\/(?:test|retry)\/[^/]+)?)$/;
export function registerSite(app) {
  app.use('/api/site/admin', async (req,res) => {
    const path = req.path.slice(1);
    if (!routes.test(path) || !['GET','POST'].includes(req.method)) return fail(res,404,'接口不存在');
    const auth = ensureAuth(db().settings);
    if (req.user !== auth.username || auth.defaultPassword) return fail(res,403,'请先在工作台设置中修改默认密码，再管理独立站');
    try {
      const key = SITE_DESK_KEY || await readFile(new URL('../../site-platform/.env.desk-key',import.meta.url),'utf8');
      const headers = {'x-desk-key':key};
      let body;
      if (req.method === 'POST') {
        if (req.is('multipart/form-data') && path === 'files') {
          headers['content-type'] = req.headers['content-type'];
          body = req;
        } else {
          headers['content-type'] = 'application/json';
          body = JSON.stringify(req.body || {});
        }
      }
      const isFiles = path === 'files' || path.startsWith('files/');
      const response = await fetch(SITE_API_BASE+'/admin/'+path,{
        method:req.method,headers,body,duplex:'half',redirect:'error',signal:AbortSignal.timeout(isFiles ? 120000 : 30000)
      });
      if (!response.ok) {
        const error = await response.json().catch(()=>({}));
        return fail(res,response.status === 401 ? 503 : response.status,error.message || '站点请求失败');
      }
      res.set('Cache-Control','no-store');
      if (path.startsWith('files/')) return res.type(response.headers.get('content-type') || 'application/octet-stream').send(Buffer.from(await response.arrayBuffer()));
      return ok(res,await response.json());
    } catch { return fail(res,503,'站点服务未连接，请在项目目录启动 npm run site'); }
  });
}
