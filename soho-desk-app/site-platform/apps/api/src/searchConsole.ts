import {readFile} from 'node:fs/promises'
import {JwtService} from '@nestjs/jwt'
import {ServiceUnavailableException} from '@nestjs/common'
const tokenURL='https://oauth2.googleapis.com/token'
async function post(url:string,body:string,token?:string){
 const r=await fetch(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),headers:token?
  {'content-type':'application/json',authorization:'Bearer '+token}:{'content-type':'application/x-www-form-urlencoded'},body})
 if(!r.ok)throw new ServiceUnavailableException('Google 返回 '+r.status+'，请检查资源名称、API 启用状态和服务账号读取权限')
 return r.json() as Promise<any>
}
export async function googleReport(startDate:string,endDate:string){
 const property=process.env.GSC_SITE_URL?.trim()
 const file=process.env.GSC_CREDENTIALS_FILE
 if(!property||!file)return {configured:false,rows:[]}
 try{
  const key=JSON.parse(await readFile(file,'utf8'))
  if(key.type!=='service_account'||!key.client_email||!key.private_key)throw Error()
  const assertion=new JwtService().sign({iss:key.client_email,scope:'https://www.googleapis.com/auth/webmasters.readonly',aud:tokenURL},
    {privateKey:key.private_key,algorithm:'RS256',expiresIn:3600})
  const {access_token}=await post(tokenURL,new URLSearchParams({assertion,grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer'}).toString())
  if(!access_token)throw Error()
  const result=await post('https://www.googleapis.com/webmasters/v3/sites/'+encodeURIComponent(property)+'/searchAnalytics/query',
    JSON.stringify({startDate,endDate,type:'web',dimensions:['query'],rowLimit:25000,dataState:'final'}),access_token)
  return {configured:true,property,rows:(result.rows||[]).map((r:any)=>({
   term:r.keys[0],clicks:r.clicks,impressions:r.impressions,ctr:Number((r.ctr*100).toFixed(2)),position:Number(r.position.toFixed(2))
  }))}
 }catch(e){
  if(e instanceof ServiceUnavailableException)throw e
  throw new ServiceUnavailableException('Google 连接失败，请检查服务账号文件与网络')
 }
}
