<script setup>
import {ref,computed,onMounted} from 'vue';
import {route,navigate} from '../router/nav.js';
import {http} from '../api/http.js';
import {toast} from '../utils/dialog.js';
import BaseModal from '../components/common/BaseModal.vue';
import PagePager from '../components/common/PagePager.vue';
import {usePager} from '../composables/usePager.js';
const section=route.name.slice(5);
const names={types:'产品类型',series:'产品系列',attributes:'属性'};
const name=names[section];
const home=section==='workbench';
const get=key=>http.get('/site/admin/'+key);
const entries=ref([]),inbox=ref([]),languages=ref([]),config=ref({types:[],series:[],attributes:[]});
const busy=ref(false),error=ref(''),query=ref(''),draft=ref(null),original=ref(''),saving=ref(false);
const filter=ref(home?'review':'all');
async function refresh(){
  busy.value=true;error.value='';
  try{
    entries.value=(await get('entries')).filter(e=>!e.archived);
    if(name)config.value=await get('templates');
    else languages.value=await get('languages');
    if(home)inbox.value=await get('inquiries');
  }catch(e){error.value=e.message}
  finally{busy.value=false}
}
onMounted(refresh);
const pages=computed(()=>entries.value.flatMap(e=>[
  ...e.pages,
  ...languages.value.filter(lang=>!e.pages.some(p=>p.lang===lang)).map(lang=>({lang,state:'MISSING',draft:{}}))
].map(p=>{
  const issues=[];
  const published=!!(p.path && p.live && languages.value.includes(p.lang));
  const data=published?p.live:p.draft;
  if(p.state==='MISSING')issues.push('未建文案');
  else if(!published)issues.push(p.path?'语言未启用':'未发布');
  if(p.state!=='MISSING'&&!data.index)issues.push('禁止索引');
  if(p.state!=='MISSING'&&!data.seoTitle)issues.push('缺少 SEO 标题');
  if(p.state!=='MISSING'&&!data.seoDescription)issues.push('缺少搜索描述');
  if(p.state!=='MISSING'&&!data.body?.trim())issues.push('正文为空');
  if(p.state!=='MISSING'&&!data.source)issues.push('缺少资料来源');
  if(p.state!=='MISSING'&&p.lang!=='en'&&p.sourceRev!==e.pages.find(v=>v.lang==='en')?.rev)issues.push('源文已更新');
  return {kind:e.kind,id:e.id,code:e.code,lang:p.lang,path:p.path,state:p.state,issues,published,index:published&&data.index};
})));
const counts=computed(()=>[
  ['待审核版本',pages.value.filter(x=>x.state==='REVIEW').length,'review'],
  ['待首次回复',inbox.value.filter(x=>x.status==='NEW').length,'inbox'],
  ['在管型号',entries.value.filter(x=>x.kind==='products').length,'products'],
  ['待检查页面',pages.value.filter(x=>x.issues.length).length,'issues']
]);
const data=computed(()=> (name?config.value[section]:pages.value.filter(x=>filter.value==='all'||(filter.value==='review'?x.state==='REVIEW':filter.value==='issues'?x.issues.length:x.index))).filter(x=>JSON.stringify(x).toLowerCase().includes(query.value.trim().toLowerCase())));
const {paged,page,pageSize,total,range,reset}=usePager(data);
function jump(action){
  if(action==='inbox')navigate('site-inquiries',{focus:{newOnly:true}});
  else if(action==='products')navigate('site');
  else {filter.value=action;reset()}
}
function edit(item){
  original.value=item?.name||'';
  draft.value=item?JSON.parse(JSON.stringify(item)):section==='attributes'?{name:'',unit:'',filter:false,compare:false}:section==='types'?{name:'',category:'',fields:[]}:{name:'',type:'',defaults:{}};
}
const categories=computed(()=>entries.value.filter(e=>e.kind==='categories'));
const title=c=>c?.facts.categoryName||c?.pages.find(p=>p.lang.startsWith('zh'))?.draft.title||c?.pages[0]?.draft.title||c?.code;
const fields=computed(()=>config.value.types.find(t=>t.name===draft.value?.type)?.fields||[]);
function refs(item){
  if(section==='attributes')return config.value.types.filter(t=>t.fields.includes(item.name)).map(t=>t.name);
  if(section==='types')return config.value.series.filter(s=>s.type===item.name).map(s=>s.name);
  return entries.value.filter(e=>e.kind==='products'&&e.facts.series===item.name).map(e=>e.code);
}
async function save(){
  if(saving.value)return;
  const v=draft.value;
  if(!v.name.trim()||section==='series'&&!v.type||section==='types'&&!v.fields.length)return toast('请填写名称并补齐模板关联','error');
  const next=JSON.parse(JSON.stringify(config.value));
  if(original.value)next[section][next[section].findIndex(x=>x.name===original.value)]=v;
  else next[section].push(v);
  saving.value=true;
  try{config.value=await http.post('/site/admin/templates',next);draft.value=null;toast('已保存','ok')}
  catch(e){toast(e.message,'error')}
  finally{saving.value=false}
}
</script>
<template>
<div class="wrap site-ops">
  <div class="toolbar"><span class="hint">寰宇国际 · 液压设备</span><span class="sp"/><el-button :loading="busy" @click="refresh">刷新</el-button></div>
  <el-alert v-if="error" :title="error" type="error" :closable="false"/>
  <template v-else-if="!busy">
    <template v-if="home">
      <div class="metrics">
        <button v-for="[label,count,key] in counts" :key="key" class="card kpi" @click="jump(key)">
          <span class="lb">{{label}}</span><span class="vl">{{count}}</span>
        </button>
      </div>
      <div class="toolbar"><el-button @click="navigate('crm')">客户跟进</el-button><el-button @click="navigate('quote')">报价与汇率</el-button><el-button @click="navigate('site-seo')">SEO / GEO 巡检</el-button></div>
    </template>
    <div class="toolbar">
      <el-input v-model="query" clearable style="width:230px" :placeholder="name?'搜索'+name:'搜索型号、语言或路径'" @input="reset"/>
      <el-select v-if="!name" v-model="filter" style="width:150px" @change="reset">
        <el-option label="全部页面" value="all"/><el-option label="待审核" value="review"/><el-option label="待检查" value="issues"/><el-option label="已允许索引" value="index"/>
      </el-select>
      <span class="sp"/>
      <el-button v-if="name" type="primary" @click="edit()">＋ 新建{{name}}</el-button>
    </div>
    <div class="card">
      <div class="hd"><h3>{{name||'页面检查'}}</h3><span class="hint">共 {{total}} 条</span></div>
      <el-table v-if="name" class="tbl" :data="paged" empty-text="暂无符合条件的记录">
        <el-table-column label="名称" prop="name" min-width="140"/>
        <el-table-column v-if="section==='attributes'" prop="unit" label="单位"/>
        <el-table-column v-if="section==='types'" label="产品分类"><template #default="{row:x}">{{title(categories.find(c=>c.code===x.category))||x.category||'通用'}}</template></el-table-column>
        <el-table-column label="模板配置" min-width="165"><template #default="{row:x}">{{section==='types'?x.fields.join('、'):section==='series'?x.type:[x.filter?'筛选':'',x.compare?'对比':''].filter(Boolean).join('、')||'仅展示'}}</template></el-table-column>
        <el-table-column :label="section==='attributes'?'引用类型':section==='types'?'关联系列':'关联型号'" min-width="170"><template #default="{row:x}">{{refs(x).join('、')||'—'}}</template></el-table-column>
        <el-table-column label="操作" width="92"><template #default="{row:x}"><el-button link type="primary" @click="edit(x)">编辑</el-button></template></el-table-column>
      </el-table>
      <el-table v-else class="tbl" :data="paged" empty-text="暂无符合条件的记录">
        <el-table-column label="代码 / 路径" min-width="175"><template #default="{row:x}">{{x.code}}<div class="hint">{{x.path}}</div></template></el-table-column>
        <el-table-column label="语言" prop="lang" width="90"/>
        <el-table-column label="版本" width="90"><template #default="{row:x}">{{({MISSING:'未创建',LIVE:'已发布',DRAFT:'草稿',REVIEW:'待审核'})[x.state]}}</template></el-table-column>
        <el-table-column label="索引设置" width="100"><template #default="{row:x}">{{x.index?'允许':'未开放'}}</template></el-table-column>
        <el-table-column label="检查结果" min-width="200"><template #default="{row:x}">{{x.issues.join('、')||'基础检查通过'}}</template></el-table-column>
        <el-table-column label="操作" width="95"><template #default="{row:x}"><el-button type="primary" link @click="navigate(x.kind==='categories'?'site-categories':x.kind==='products'?'site':'site-content',{focus:{entry:x.id,lang:x.lang}})">打开编辑</el-button></template></el-table-column>
      </el-table>
      <PagePager v-model:page="page" v-model:page-size="pageSize" :total="total" :range="range"/>
    </div>
    <p class="hint">{{name?'模板修改不会覆盖已有型号。请在产品编辑页选择系列并补充参数。':'已发布页面检查线上版本，未发布页面检查草稿。索引设置不代表搜索引擎已经收录。'}}</p>
  </template>
  <BaseModal v-if="draft" :title="(original?'编辑':'新建')+name" @close="!saving&&(draft=null)" @ok="save">
    <el-form label-position="top">
      <el-form-item label="名称"><el-input v-model.trim="draft.name" :disabled="!!original" maxlength="120"/></el-form-item>
      <template v-if="section==='attributes'">
        <el-form-item label="单位"><el-input v-model="draft.unit" maxlength="80"/></el-form-item>
        <el-checkbox v-model="draft.filter">用于筛选</el-checkbox><el-checkbox v-model="draft.compare">用于对比</el-checkbox>
      </template>
      <template v-else-if="section==='types'">
        <el-form-item label="产品分类"><el-select v-model="draft.category" clearable filterable placeholder="不指定时作为通用模板">
          <el-option v-for="c in categories" :key="c.code" :value="c.code" :label="title(c)+' · '+c.code"/>
        </el-select></el-form-item>
      <el-form-item label="模板属性">
        <el-select multiple filterable v-model="draft.fields" no-data-text="请先在属性字典新建属性"><el-option v-for="a in config.attributes" :value="a.name" :key="a.name"/></el-select>
      </el-form-item></template>
      <template v-else>
        <el-form-item label="产品类型"><el-select v-model="draft.type" :disabled="!!original" no-data-text="请先新建产品类型" @change="draft.defaults={}"><el-option v-for="t in config.types" :value="t.name" :key="t.name"/></el-select></el-form-item>
        <el-form-item v-for="key in fields" :key="key" :label="key+' · 默认值'"><el-input v-model="draft.defaults[key]" placeholder="可留空，由型号填写"/></el-form-item>
      </template>
    </el-form>
  </BaseModal>
</div>
</template>
<style scoped>
.metrics{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:14px}
.kpi{cursor:pointer;text-align:left;color:var(--ink)}
.kpi:hover{border-color:var(--acc)}
.vl{display:block}
.hint{font-size:12px;color:var(--mut);line-height:1.6}
p.hint{margin-top:12px}
@media(max-width:860px){.metrics{grid-template-columns:repeat(2,1fr)}}
</style>
