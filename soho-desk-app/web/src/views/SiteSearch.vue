<script setup>
import {ref, computed, onMounted, watch} from 'vue'
import {http} from '../api/http.js'
import {exportSearch} from './exportSearch.js'

const tab=ref('local'), google=computed(()=>tab.value==='google')
const date=offset=>new Date(Date.now()+28800000-offset*86400000).toISOString().slice(0,10)
const dates=ref([date(29),date(0)])
const term=ref(''),lang=ref(''),zero=ref(false),page=ref(1)
const report=ref(null),busy=ref(false),error=ref(''),sort=ref({})
const localColumns={term:'搜索词',lang:'语言',searches:'搜索次数',matches:'最近匹配数',zeros:'零结果次数',inquiries:'关联询盘',latest:'最近搜索时间',scope:'最近搜索页面'}
const googleColumns={term:'Google 搜索词',clicks:'点击次数',impressions:'曝光次数',ctr:'点击率 (%)',position:'平均排名'}
const columns=computed(()=>google.value?googleColumns:localColumns)
const rows=computed(()=>report.value?.rows||[])
const langs=computed(()=>[...new Set(rows.value.map(r=>r.lang))])
const filtered=computed(()=>{
 const key=term.value.trim().toLowerCase()
 const list=rows.value.filter(r=>r.term.toLowerCase().includes(key)&&(!lang.value||r.lang===lang.value)&&(!zero.value||r.zeros>0))
 const {prop,order}=sort.value
 if(order)list.sort((a,b)=>(order==='ascending'?1:-1)*(typeof a[prop]==='number'?a[prop]-b[prop]:String(a[prop]).localeCompare(String(b[prop]))))
 return list
})
const metrics=computed(()=>{
 const sum=k=>filtered.value.reduce((n,r)=>n+r[k],0)
 return google.value?{'可见查询词':filtered.value.length,'可见词点击':sum('clicks'),'可见词曝光':sum('impressions'),'加权点击率':sum('impressions')?(100*sum('clicks')/sum('impressions')).toFixed(2)+'%':'—'}:
 {'搜索次数':sum('searches'),'关键词数':new Set(filtered.value.map(r=>r.term)).size,'零结果次数':sum('zeros'),'关联询盘':sum('inquiries')}
})
let version=0
async function refresh(){
 const current=++version
 busy.value=true;error.value='';report.value=null;page.value=1
 try{
  const [start,end]=dates.value
  const data=await http.post('/site/admin/search-report',{start,end,google:google.value})
  if(current===version)report.value=data
 }catch(e){if(current===version)error.value=e.message}
 finally{if(current===version)busy.value=false}
}
watch(tab,()=>{term.value='';lang.value='';zero.value=false;sort.value={};refresh()})
watch([term,lang,zero,sort],()=>page.value=1)
onMounted(refresh)
</script>
<template>
<div class="wrap site-ops search-report">
 <el-tabs v-model="tab"><el-tab-pane label="站内搜索" name="local"/><el-tab-pane label="Google Search Console" name="google"/></el-tabs>
 <div class="toolbar">
  <el-date-picker v-model="dates" type="daterange" value-format="YYYY-MM-DD" :clearable="false" :disabled-date="d=>d>Date.now()" range-separator="至" @change="refresh"/>
  <el-input v-model="term" clearable placeholder="筛选关键词"/>
  <el-select v-if="!google" v-model="lang" clearable placeholder="全部语言"><el-option v-for="l in langs" :key="l" :label="l" :value="l"/></el-select>
  <el-checkbox v-if="!google" v-model="zero">有零结果记录</el-checkbox>
  <el-button type="primary" :loading="busy" @click="refresh">刷新</el-button>
  <el-button :disabled="!filtered.length" @click="exportSearch(columns,filtered,tab)">导出 Excel</el-button>
 </div>
 <el-alert v-if="error" type="error" :title="error" :closable="false"/>
 <div v-else-if="google&&report?.configured===false" class="card help">
  <h3>连接 Google Search Console</h3>
  <p>在 Google Cloud 启用 Search Console API，创建服务账号，并在 Search Console 的「设置 → 用户和权限」中向该账号邮箱授予读取权限。</p>
  <p>在独立站服务端 site-platform/.env 设置以下两项，重启独立站 API 后刷新。密钥文件请保存在项目和公开目录之外。</p>
  <pre>GSC_SITE_URL=sc-domain:example.com
GSC_CREDENTIALS_FILE=/absolute/path/service-account.json</pre>
  <p>资源名须与已验证的站点一致。网址前缀资源请填写完整网址及末尾斜杠。</p>
 </div>
 <template v-else-if="!error">
  <div class="summary"><div class="card" v-for="(value,label) in metrics" :key="label"><span class="hint">{{label}}</span><strong>{{busy?'—':value}}</strong></div></div>
  <div class="card">
   <p class="hint" v-if="google">{{report?.property}} · 按美国太平洋时间查询已完成处理的网页搜索数据，最多返回 25,000 个查询词。部分查询词不可见，合计可能低于站点总数。</p>
   <p class="hint" v-else>按北京时间统计，最多查询 366 天。同一标签页、页面和搜索词 5 分钟内合并。询盘归入提交前 30 分钟内最近一次搜索。匹配数取最后一次，零结果次数统计整个区间。</p>
   <el-table :key="tab" class="tbl" :data="filtered.slice((page-1)*20,page*20)" @sort-change="v=>sort=v" :empty-text="busy?'正在查询…':'所选范围暂无搜索记录'">
    <el-table-column v-for="(label,k) in columns" :key="k" :prop="k" :label="label" sortable="custom" show-overflow-tooltip :min-width="k==='term'||k==='latest'||k==='scope'?185:125">
     <template #default="{row}">{{k==='latest'?new Date(row[k]).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}):row[k]}}</template>
    </el-table-column>
   </el-table>
   <el-pagination v-model:current-page="page" :page-size="20" :total="filtered.length" layout="total, prev, pager, next"/>
  </div>
 </template>
</div>
</template>
<style scoped>
.toolbar{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:16px}
.toolbar .el-input{width:190px}.toolbar .el-select{width:130px}
.toolbar :deep(.el-date-editor){max-width:300px}
.summary{display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:14px;margin-bottom:16px}
.card{padding:18px;min-width:0}.summary strong{display:block;font-size:26px;margin-top:6px}
.help{line-height:1.9}.help pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#f2f5fa;padding:14px}
.el-pagination{margin-top:16px}.hint{margin-bottom:14px}
</style>
