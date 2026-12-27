import {test} from 'node:test'
import assert from 'node:assert/strict'
import {generateKeyPairSync} from 'node:crypto'
import {mkdtemp,writeFile,unlink,rmdir} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {googleReport} from '../apps/api/dist/searchConsole.js'

test('Search Console read-only authorization, query metrics and permission errors',async t=>{
 const start='2026-01-01',end='2026-01-31'
 const dir=await mkdtemp(join(tmpdir(),'gsc-test-'))
 const file=join(dir,'test.json')
 const old={...process.env}
 t.after(async()=>{
  for(const name of ['GSC_SITE_URL','GSC_CREDENTIALS_FILE']){
   if(old[name]===undefined)delete process.env[name]
   else process.env[name]=old[name]
  }
  await unlink(file)
  await rmdir(dir)
 })
 const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048})
 await writeFile(file,JSON.stringify({type:'service_account',client_email:'test@example.invalid',private_key:privateKey.export({type:'pkcs8',format:'pem'})}),{mode:0o600})
 delete process.env.GSC_SITE_URL
 assert.equal((await googleReport(start,end)).configured,false)
 process.env.GSC_SITE_URL='sc-domain:example.com'
 process.env.GSC_CREDENTIALS_FILE=file
 let deny=false
 t.mock.method(globalThis,'fetch',async (url,options)=>{
  if(url==='https://oauth2.googleapis.com/token'){
   const token=new URLSearchParams(options.body).get('assertion')
   const claims=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString())
   assert.equal(claims.scope,'https://www.googleapis.com/auth/webmasters.readonly')
   return Response.json({access_token:'local-test'})
  }
  assert.match(url,/sites\/sc-domain%3Aexample.com\/searchAnalytics\/query$/)
  assert.equal(options.headers.authorization,'Bearer local-test')
  const request=JSON.parse(options.body)
  assert.deepEqual(request.dimensions,['query'])
  assert.equal(request.startDate,start)
  assert.equal(request.endDate,end)
  if(deny)return new Response(null,{status:403})
  return Response.json({rows:[{keys:['hydraulic pump'],clicks:4,impressions:100,ctr:0.04,position:8.327}]})
 })
 assert.deepEqual((await googleReport(start,end)).rows,[{term:'hydraulic pump',clicks:4,impressions:100,ctr:4,position:8.33}])
 deny=true
 await assert.rejects(googleReport(start,end),/403/)
})
