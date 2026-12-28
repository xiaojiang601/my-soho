import fs from 'node:fs'
import path from 'node:path'
import {db,uid,touch} from '../db/index.js'
import {ingestInbound} from '../services/inbound.js'
import {mediaAbsPath} from '../services/media.js'
import {MAX_BYTES} from '../services/msgTypes.js'

const profile=path.resolve('.wa-profile')
const direct=id=>/^\d+@(c\.us|lid)$/.test(id)
const kinds={chat:'text',ptt:'audio',audio:'audio',video:'video',image:'image',document:'document',sticker:'sticker'}
const messageKey=(owner,id)=>'waweb:'+owner+':'+id

async function createClient(){
 const {default:wa}=await import('whatsapp-web.js')
 const executablePath=[process.env.WA_CHROME_PATH,'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(p=>p&&fs.existsSync(p))
 if(!executablePath)throw Error('未找到 Chrome，请设置 WA_CHROME_PATH')
 fs.mkdirSync(profile,{recursive:true,mode:0o700})
 return new wa.Client({
  authStrategy:new wa.LocalAuth({dataPath:profile}),
  webVersionCache:{type:'none'},qrMaxRetries:5,userAgent:false,
  puppeteer:{headless:true,executablePath}
 })
}

export class PersonalWhatsApp {
 client=null
 state='offline'
 qr=''
 owner=''
 warning=''
 // message_create can fire before the inbox route commits our outgoing row.
 sentIds=new Set()
 pending=Promise.resolve()
 async start(factory=createClient){
  if(this.client||this.state==='starting'||this.state==='closing')return
  this.state='starting'
  this.warning=''
  let client
  try{client=await factory()}catch{
   this.state='error'
   this.warning='无法启动，请检查本机 Chrome 和 WA_CHROME_PATH'
   return
  }
  if(this.state!=='starting')return
  this.client=client
  const active=()=>this.client===client
  const failed=()=>{
   if(!active())return
   this.warning='连接已断开，请检查 Chrome、网络和手机关联设备，然后重新连接。'
   void this.stop(false,'error')
  }
  client.on('qr',async value=>{
   if(!active())return
   this.state='qr'
   this.qr=''
   const version=++this.qrVersion
   try{
    const {default:code}=await import('qrcode')
    const data=await code.toDataURL(value,{width:320,margin:3})
    if(active()&&this.state==='qr'&&version===this.qrVersion)this.qr=data
   }catch{failed()}
  })
  client.on('authenticated',()=>{if(active()){this.state='syncing';this.qr=''}})
  client.on('ready',()=>{
   if(!active())return
   this.owner=client.info?.wid?._serialized
   if(!direct(this.owner))return failed()
   this.state='online'
   this.qr=''
   this.warning=''
  })
  client.on('auth_failure',failed)
  client.on('disconnected',failed)
  client.on('message_create',msg=>{
   if(!active())return
   this.enqueue(()=>this.receive(client,msg,false)).catch(()=>{this.warning='有消息未能同步，请重新导入该会话'})
  })
  const timer=setTimeout(()=>{if(active()&&this.state!=='online')failed()},240000)
  timer.unref()
  void client.initialize().then(async()=>{
   if(!active())await client.destroy()
   else client.pupBrowser?.once('disconnected',failed)
  }).catch(failed)
 }
 qrVersion=0
 enqueue(fn){
  const job=this.pending.then(fn)
  this.pending=job.catch(()=>{})
  return job
 }
 async stop(logout=false,state='offline'){
  if(this.state==='closing')return
  if(state==='offline')this.warning=''
  const client=this.client
  this.state='closing'
  this.client=null
  this.owner=this.qr=''
  try{
   if(logout&&client)await client.logout()
  }catch{this.warning='远程退出未确认，请在手机的关联设备里移除此设备。'}
  finally{
   if(client)await client.destroy().catch(()=>{})
   if(logout){
    try{await fs.promises.rm(path.join(profile,'session'),{recursive:true,force:true,maxRetries:3})}
    catch{this.warning='本地会话清理失败，请检查 Chrome 是否仍在运行。'}
   }
   this.state=state
  }
 }
 status(){
  return {state:this.state,qr:this.qr,owner:this.owner,warning:this.warning,saved:fs.existsSync(path.join(profile,'session'))}
 }
 find(peer){
  return db().conversations.find(c=>c.channel==='waweb'&&c.waOwner===this.owner&&c.waPeer===peer)
 }
 async chats(){
  const client=this.client
  if(this.state!=='online')throw Error()
  const chats=await client.getChats()
  if(client!==this.client)throw Error()
  return chats.filter(c=>!c.isGroup&&direct(c.id._serialized)&&c.id._serialized!==this.owner)
   .map(c=>({id:c.id._serialized,name:c.name||c.id.user,enabled:!!this.find(c.id._serialized)?.waEnabled}))
 }
 async select(peer,enabled){
  if(!direct(peer)||this.state!=='online'||peer===this.owner)throw Error()
  let conv=this.find(peer)
  if(!enabled){
   if(!conv)throw Error()
   conv.waEnabled=false
   touch('message')
   return conv.id
  }
  const client=this.client
  const chat=await client.getChatById(peer)
  if(chat?.isGroup||chat?.id?._serialized!==peer||client!==this.client)throw Error()
  conv=this.find(peer)
  if(!conv){
   conv={id:uid('cv'),channel:'waweb',waOwner:this.owner,waPeer:peer,
    externalId:peer.endsWith('@c.us')?peer.split('@')[0]:peer,
    name:chat.name||peer,company:'',customerId:'',unread:0,lastAt:new Date().toISOString(),demo:false}
   db().conversations.push(conv)
  }
  conv.waEnabled=true
  touch('message')
  this.enqueue(async()=>{
   if(client!==this.client||!conv.waEnabled)return
   const messages=await chat.fetchMessages({limit:30})
   for(const m of messages)await this.receive(client,m,true)
  }).catch(()=>{this.warning='历史记录未完全载入，可重试同步。'})
  return conv.id
 }
 async receive(client,msg,history){
  if(client!==this.client||this.state!=='online'||!msg.id?._serialized||msg.isStatus||msg.isEphemeral||msg._data?.isViewOnce)return
  const peer=msg.fromMe?msg.to:msg.from
  const c=this.find(peer)
  const kind=kinds[msg.type]
  if(!direct(peer)||!c?.waEnabled||!kind)return
  const key=messageKey(this.owner,msg.id._serialized)
  if(this.sentIds.has(key)||db().messages.some(m=>m.channelMsgId===key))return
  let media
  if(!history&&msg.hasMedia&&(!msg._data?.size||msg._data.size<=MAX_BYTES[kind])){
   const item=await msg.downloadMedia().catch(()=>null)
   if(item?.data&&item.data.length<=Math.ceil(MAX_BYTES[kind]/3)*4){
    const mime=item.mimetype.split(';')[0]
    if(/^(image\/(jpeg|png|gif|webp)|audio\/[\w.+-]+|video\/[\w.+-]+|application\/(pdf|zip|msword|vnd\.[\w.-]+)|text\/plain)$/.test(mime)){
     media={buf:Buffer.from(item.data,'base64'),mime,name:item.filename||kind+'.'+mime.split('/')[1]}
    }
   }
  }
  if(client!==this.client||!c.waEnabled)return
  await ingestInbound({channel:'waweb',externalId:c.externalId,personalConv:c,history,
   outgoing:!!msg.fromMe,kind,media,channelMsgId:key,ts:new Date(msg.timestamp*1000).toISOString(),
   text:kind==='text'?msg.body:'',caption:kind==='text'?'':(msg.body||'')+(media?'':' [附件请在手机查看]')})
 }
 async send(c,text,file,kind,voice){
  return this.enqueue(async()=>{
   if(this.state!=='online'||!c.waEnabled||!direct(c.waPeer)||this.find(c.waPeer)!==c)
    return {ok:false,error:'扫码账号未连接或会话已暂停'}
   try{
    const client=this.client
    const owner=this.owner
    const options={sendSeen:false}
    let content=text
    if(file){
     const {default:wa}=await import('whatsapp-web.js')
     content=new wa.MessageMedia(file.mime,(await fs.promises.readFile(mediaAbsPath(file))).toString('base64'),file.name)
     Object.assign(options,{caption:text,sendMediaAsDocument:kind==='document',sendAudioAsVoice:!!voice&&kind==='audio'})
    }
    if(client!==this.client||!c.waEnabled)throw Error()
    const sent=await client.sendMessage(c.waPeer,content,options)
    if(!sent?.id?._serialized)throw Error()
    const id=messageKey(owner,sent.id._serialized)
    this.sentIds.add(id)
    if(this.sentIds.size>256)this.sentIds.delete(this.sentIds.values().next().value)
    return {ok:true,id}
   }catch{return {ok:false,error:'发送未确认，请先核对手机记录，避免重复发送'}}
  })
 }
}
export const personalWA=new PersonalWhatsApp()
