import {db} from '../db/index.js'
import {ensureAuth} from '../auth/password.js'
import {ok,fail,wrap} from '../lib/http.js'
import {personalWA as wa} from '../channels/whatsappWeb.js'

export function registerPersonalWA(app){
 app.use('/api/personal-wa',(req,res,next)=>{
  res.set('Cache-Control','no-store')
  const auth=ensureAuth(db().settings)
  if(req.user!==auth.username||auth.defaultPassword)return fail(res,403,'请先修改工作台默认密码')
  if(!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)||req.get('x-forwarded-for')||!req.get('authorization'))
   return fail(res,403,'请在本机通过 localhost 打开工作台')
  next()
 })
 app.get('/api/personal-wa/status',(req,res)=>ok(res,wa.status()))
 app.post('/api/personal-wa/start',wrap(async(req,res)=>{
  await wa.start()
  ok(res,wa.status())
 }))
 app.post('/api/personal-wa/stop',wrap(async(req,res)=>{
  await wa.stop(req.body?.logout===true)
  ok(res,wa.status())
 }))
 app.get('/api/personal-wa/chats',wrap(async(req,res)=>{
  try{return ok(res,await wa.chats())}catch{return fail(res,409,'会话列表暂不可用，请确认连接后刷新')}
 }))
 app.post('/api/personal-wa/select',wrap(async(req,res)=>{
  try{
   const id=await wa.select(String(req.body?.peer||''),req.body?.enabled===true)
   return ok(res,{id})
  }catch{return fail(res,409,'无法同步该单聊，请刷新列表')}
 }))
}
