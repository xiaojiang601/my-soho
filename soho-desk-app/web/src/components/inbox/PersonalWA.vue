<script setup>
import {ref,computed,onMounted,onBeforeUnmount} from 'vue'
import {ElMessageBox} from 'element-plus'
import {http} from '../../api/http.js'
import {loadInbox} from '../../stores/app.js'
const emit=defineEmits(['status','selected'])
const show=ref(false),status=ref({state:'offline'}),busy=ref(false),error=ref(''),chats=ref([]),query=ref('')
const states={starting:'启动中',qr:'等待扫码',syncing:'登录中',online:'在线',closing:'断开中',offline:'未连接',error:'连接失败'}
const base='/personal-wa/'
const shown=computed(()=>chats.value.filter(c=>(c.name+' '+c.id).toLowerCase().includes(query.value.trim().toLowerCase())))
let timer,loading=false
function update(s){
 status.value=s
 emit('status',{owner:s.owner,state:s.state})
 if(s.state!=='online')chats.value=[]
}
async function poll(){
 if(loading||busy.value)return
 loading=true
 try{
  const s=await http.get(base+'status')
  if(!busy.value){
   const connected=s.state==='online'&&status.value.state!=='online'
   update(s)
   if(connected&&show.value)await refresh()
  }
 }catch(e){update({state:'offline'});error.value=e.message}
 finally{loading=false}
}
async function run(fn){
 if(busy.value)return
 busy.value=true;error.value=''
 try{await fn()}catch(e){error.value=e.message}
 finally{busy.value=false}
}
function refresh(){return run(async()=>{chats.value=await http.get(base+'chats')})}
async function open(){
 show.value=true;error.value=''
 if(status.value.state==='online')await refresh()
 else await poll()
}
function start(){return run(async()=>update(await http.post(base+'start')))}
async function stop(logout){
 if(logout)try{await ElMessageBox.confirm('退出关联设备并清除本机登录会话？已同步的工作台消息会保留。','退出 WhatsApp',{type:'warning'})}catch{return}
 await run(async()=>update(await http.post(base+'stop',{logout})))
}
function toggle(c,enabled){
 return run(async()=>{
  const {id}=await http.post(base+'select',{peer:c.id,enabled})
  c.enabled=enabled
  await loadInbox()
  if(enabled){show.value=false;emit('selected',id)}
 })
}
onMounted(()=>{poll();timer=setInterval(()=>{if(show.value||!['offline','error'].includes(status.value.state))poll()},2500)})
onBeforeUnmount(()=>clearInterval(timer))
</script>
<template>
 <el-button size="small" plain :type="status.state==='online'?'success':'primary'" @click="open">WhatsApp · {{status.state==='offline'?'扫码':states[status.state]}}</el-button>
 <el-dialog v-model="show" title="个人 WhatsApp · 关联设备" width="min(520px,94vw)" append-to-body destroy-on-close>
  <div class="wa-box">
   <div class="wa-row">
    <el-tag :type="status.state==='online'?'success':'info'">{{states[status.state]}}</el-tag>
    <span v-if="status.owner">{{status.owner.split('@')[0]}}</span>
    <el-button v-if="['offline','error'].includes(status.state)" type="primary" :loading="busy" @click="start">{{status.saved?'重新连接':'开始扫码'}}</el-button>
    <el-button v-else :disabled="busy" @click="stop(false)">断开</el-button>
    <el-button v-if="status.saved||status.state==='online'" text type="danger" :disabled="busy" @click="stop(true)">退出登录</el-button>
   </div>
   <el-alert v-if="error||status.warning" type="warning" :closable="false" :title="error||status.warning"/>
   <template v-if="status.state!=='online'">
    <p>非官方 WhatsApp Web 接入，可能掉线或导致账号受限。使用本机 Chrome 独立保存登录状态，重启工作台后点「重新连接」。</p>
    <img v-if="status.qr" :src="status.qr" alt="WhatsApp 登录二维码">
    <p v-if="status.state==='qr'">打开手机 WhatsApp → 关联设备 → 关联新设备。请勿分享二维码。</p>
    <p v-if="status.state==='starting'">正在启动 Chrome 并连接 WhatsApp Web…</p>
    <p>只同步你选中的单聊。断开保留本机登录；彻底解除关联请在手机上检查已关联设备。</p>
   </template>
   <template v-else>
    <p>选择单聊后导入最近最多 30 条可用消息，历史附件在手机查看。暂停后保留已导入内容。手动翻译及发送翻译会使用工作台配置的服务。</p>
    <div class="wa-row"><el-input v-model="query" placeholder="搜索已有单聊" clearable/><el-button :loading="busy" @click="refresh">刷新</el-button></div>
    <div class="wa-list">
     <div class="wa-row" v-for="c in shown" :key="c.id">
      <span>{{c.name}}</span>
      <el-button v-if="c.enabled" link :disabled="busy" @click="toggle(c,false)">暂停</el-button>
      <el-button size="small" :disabled="busy" @click="toggle(c,true)">{{c.enabled?'重新同步':'同步并打开'}}</el-button>
     </div>
     <el-empty v-if="!shown.length&&!busy" description="暂无匹配的单聊" :image-size="55"/>
    </div>
   </template>
  </div>
 </el-dialog>
</template>
<style scoped>
.wa-box{display:grid;gap:14px;line-height:1.65}
.wa-box p{margin:0}
.wa-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.wa-row .el-input,.wa-row span{min-width:0;flex:1;overflow-wrap:anywhere}
.wa-row .el-button{margin:0}
.wa-box img{width:min(100%,300px);margin:auto}
.wa-list{max-height:42vh;overflow:auto}
.wa-list .wa-row{padding:10px 0;border-bottom:1px solid var(--el-border-color-lighter)}
</style>
