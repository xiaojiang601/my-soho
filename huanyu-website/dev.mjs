import {spawn} from 'node:child_process'
import {existsSync,readFileSync} from 'node:fs'
import {parseEnv} from 'node:util'
import {setTimeout as sleep} from 'node:timers/promises'

const local='http://127.0.0.1:14008/api/v1'
const env=existsSync('.env')?parseEnv(readFileSync('.env','utf8')):{}
const endpoint=(process.env.NUXT_INTERNAL_API||env.NUXT_INTERNAL_API||local).replace(/\/+$/,'')
const children=new Set()
let stopping=false
function stop(code){
 if(stopping)return
 stopping=true
 process.exitCode=code
 for(const child of children)child.kill('SIGTERM')
}
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>stop(0))
function run(command,args,cwd){
 const child=spawn(command,args,{cwd,stdio:'inherit'})
 children.add(child)
 child.once('error',e=>{console.error(e.message);stop(1)})
 child.once('exit',code=>{children.delete(child);stop(code??1)})
}
async function healthy(){
 try{
  const res=await fetch(local+'/health',{signal:AbortSignal.timeout(2000)})
  if(res.ok&&(await res.json()).ok)return true
 }catch(e){
  if(e.cause?.code==='ECONNREFUSED')return false
 }
 throw Error('14008 服务未就绪，请检查独立站 API 和数据库。')
}
try{
 if(endpoint===local&&!await healthy()){
  const cwd=new URL('../soho-desk-app/site-platform/',import.meta.url)
  if(!existsSync(new URL('desk.sh',cwd)))throw Error('请先在 soho-desk-app 中执行 npm run site')
  console.log('正在启动独立站数据服务，请确保 Docker 已运行。')
  run('bash',['desk.sh'],cwd)
  for(let i=0;!stopping&&!await healthy();i++){
   if(i>=240)throw Error('独立站 API 启动超时')
   await sleep(500)
  }
 }
 if(!stopping)run('node_modules/.bin/nuxt',['dev','--host','127.0.0.1','--port','13008',...process.argv.slice(2)])
}catch(e){console.error(e.message);stop(1)}
