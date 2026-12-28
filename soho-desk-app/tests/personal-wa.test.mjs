import test from 'node:test'
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'

test('personal WhatsApp is opt-in, scoped to a single account and deduplicates echoes',async t=>{
 const cwd=process.cwd(),dir=mkdtempSync(tmpdir()+'/wa-test-')
 process.chdir(dir)
 t.after(()=>{process.chdir(cwd);rmSync(dir,{force:true,recursive:true})})
 const {db}=await import('../server/db/index.js')
 const {personalWA:wa}=await import('../server/channels/whatsappWeb.js')
 const {createApp}=await import('../server/app.js')
 const {changePassword,createSession}=await import('../server/auth/password.js')
 const server=createApp().listen(0,'127.0.0.1')
 await new Promise(r=>server.once('listening',r))
 t.after(()=>{server.closeAllConnections();server.close()})
 const base='http://127.0.0.1:'+server.address().port+'/api/'
 const headers={Authorization:'Bearer '+createSession('admin').token,'Content-Type':'application/json'}
 const url=base+'personal-wa/status'
 assert.equal((await fetch(url)).status,401)
 assert.equal((await fetch(url,{headers})).status,403)
 changePassword(db().settings,crypto.randomUUID())
 assert.equal((await fetch(url,{headers})).status,200)
 const peer='12345678@c.us'
 const msg=(id,fromMe=false)=>({id:{_serialized:id},fromMe,from:peer,to:peer,timestamp:1711000000,type:'chat',body:'hello'})
 const chat={id:{_serialized:peer},name:'Customer',fetchMessages:async()=>[msg('one'),msg('two',true)]}
 const client=Object.assign(new EventEmitter(),{
  info:{wid:{_serialized:'43210@c.us'}},initialize:async()=>{},destroy:async()=>{},
  getChatById:async()=>chat,getChats:async()=>[chat,{isGroup:true}],
  sendMessage:async to=>{assert.equal(to,peer);const sent=msg('reply',true);client.emit('message_create',sent);return sent}
 })
 await wa.start(async()=>client)
 client.emit('ready')
 assert.equal((await wa.chats()).length,1)
 client.emit('message_create',msg('ignored'))
 await wa.pending
 assert.equal(wa.find(peer),undefined)
 await assert.rejects(wa.select('1@g.us',true))
 const id=await wa.select(peer,true)
 await wa.pending
 const c=wa.find(peer),messages=()=>db().messages.filter(m=>m.convId===id)
 assert.deepEqual(messages().map(m=>m.dir),['in','out'])
 assert.equal(c.unread,0)
 client.emit('message_create',msg('live'))
 client.emit('message_create',msg('live'))
 await wa.pending
 assert.equal(c.unread,1)
 const response=await fetch(base+'inbox/'+id+'/send',{method:'POST',headers,body:JSON.stringify({text:'ok',target:'raw'})})
 assert.equal((await response.json()).data.delivered,true)
 await wa.pending
 assert.equal(messages().length,4)
 await wa.select(peer,false)
 client.emit('message_create',msg('paused'))
 await wa.pending
 assert.equal(messages().length,4)
 assert.equal((await wa.send(c,'no')).ok,false)
 await wa.stop()
 client.info.wid._serialized='54321@c.us'
 await wa.start(async()=>client)
 client.emit('ready')
 assert.equal(wa.find(peer),undefined)
 await wa.stop()
})
