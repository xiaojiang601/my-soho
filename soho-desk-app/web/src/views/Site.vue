<script setup lang="ts">
import {ref,computed,onMounted,watch} from 'vue';
import MarkdownEditor from '../components/content/MarkdownEditor.vue';
import ContentPreview from '../components/content/ContentPreview.vue';
import {ElMessage} from 'element-plus';
import {requestBlob} from '../api/http.js';
import {confirmDelete} from '../utils/dialog.js';
import {usePager} from '../composables/usePager.js';
import PagePager from '../components/common/PagePager.vue';
import { store, loadState } from '../stores/app.js';
import { http } from '../api/http.js';
import { toast } from '../utils/dialog.js';
import BaseModal from '../components/common/BaseModal.vue';
import SaveQuoteModal from '../components/quotes/SaveQuoteModal.vue';
import {sitePages} from '../router/site.js';
import { route, navigate, takeFocus } from '../router/nav.js';
const inquiry = ref(null), selected = ref(''), busy = ref(false), quoteDraft = ref(null);
function matches(email) {
  return email ? store.state.customers.filter(c => String(c.email || '').trim().toLowerCase() === email.toLowerCase()) : [];
}
const candidates = computed(() => matches(inquiry.value?.email));

function transfer(x:any, action:string) {
  if (action==='product') {
    const specs=x.facts.specs.map((s:any)=>s.name+' '+s.value+s.unit).join(', ');
    quoteDraft.value={siteItems:[{d:[x.code,x.facts.series,specs].filter(Boolean).join(' · '),q:1,u:0}]};
    return;
  }
  const {name,email,company,country,lines,message}=x.payload;
  const found=matches(email);
  selected.value=found.length===1 ? found[0].id : '';
  if(action==='quote') quoteDraft.value={custId:selected.value,siteItems:lines.map((l:any)=>({d:l.model,q:l.qty,u:0}))};
  else inquiry.value={id:x.id,name,email,company,country,summary:lines.map((l:any)=>l.model+' × '+l.qty).join('，')+' '+message};
}
async function importCustomer() {
  if (busy.value) return;
  if (candidates.value.length && !selected.value) return toast('请选择要关联的客户','error');
  busy.value = true;
  try {
    const result = await http.post('/site/customer',{...inquiry.value,customerId:selected.value});
    await loadState();
    inquiry.value = null;
    toast(result.repeated ? '该询盘已转入，未重复添加' : '已写入客户跟进','ok');
  } catch(e) { toast(e.message,'error'); }
  finally { busy.value = false; }
}

const loading=ref(false), error=ref(''), lead=ref<any>(), keyword=ref('');
const states:any={DRAFT:'草稿',REVIEW:'待审核',LIVE:'已发布',NEW:'新询盘',CONTACTED:'已联系',QUALIFIED:'有效',QUOTED:'已报价',NEGOTIATING:'洽谈中',WON:'成交',LOST:'未成交',SPAM:'垃圾'};
const tabs=['site','site-inquiries','site-ai','site-languages','site-account','site-logs'].map(n=>sitePages.find(p=>p.name===n)!.label);
const templates=ref<any>({revision:0,attributes:[],types:[],series:[]});
const selectedType=ref('');
const seriesTemplate=computed(()=>templates.value.series.find(s=>s.name===row.value?.facts.series));
const categories=computed(()=>rows.value.filter(c=>c.kind==='categories'&&!c.archived));
function categoryTitle(c:any){
  return c?.facts.categoryName||c?.pages.find(p=>p.lang.startsWith('zh'))?.draft.title||c?.pages[0]?.draft.title||c?.code;
}
function categoryPath(code:string,exclude=''){
  const path=[],seen=new Set<string>();
  while(code){
    if(code===exclude||seen.has(code))return '';
    seen.add(code);
    const c=categories.value.find(c=>c.code===code);
    path.unshift(categoryTitle(c)||code);
    code=c?.facts.category;
  }
  return path.join(' / ');
}
const choices=computed(()=>categories.value.map(c=>({code:c.code,label:categoryPath(c.code,categoryPage?row.value?.code:'')})).filter(c=>c.label));
const availableTypes=computed(()=>templates.value.types.filter(t=>!t.category||t.category===row.value?.facts.category));
const availableSeries=computed(()=>templates.value.series.filter(s=>s.type===selectedType.value));
const added=new Map<any,string>();
function switchTemplate(level:string){
  const facts=row.value.facts;
  facts.specs=facts.specs.filter(s=>!added.has(s)||added.get(s)!==JSON.stringify(s));
  added.clear();
  if(level==='category')selectedType.value='';
  if(level!=='series')facts.series='';
  facts.productType=selectedType.value;
  applyTemplate();
}
function applyTemplate(){
  const series=seriesTemplate.value;
  const type=templates.value.types.find(t=>t.name===(series?.type||selectedType.value));
  if(!type) return;
  const specs=row.value.facts.specs;
  for(const name of type.fields){
    if(specs.some(s=>s.name===name)) continue;
    const attr=templates.value.attributes.find(a=>a.name===name);
    specs.push({name,unit:attr?.unit||'',value:series?.defaults[name]||''});
    const inserted=specs[specs.length-1];
    added.set(inserted,JSON.stringify(inserted));
  }
}
function csv(){
  const escape=(v:any)=>'"'+String(v??'').replace(/^([=+@-])/,"'$1").replaceAll('"','""')+'"';
  const data=[['型号','分类','系列','语言','状态'],...list.value.map(x=>[x.code,x.facts.category,x.facts.series,lang.value,states[x.pages.find(p=>p.lang===lang.value)?.state]||'未建文案'])];
  download(new Blob(['\uFEFF'+data.map(r=>r.map(escape).join(',')).join('\r\n')],{type:'text/csv'}),'products.csv');
}

function addCategorySection(key:string){
  const cn=lang.value.startsWith('zh')
  const title=key==='guide'?(cn?'选型指南':'Selection guide'):key==='apps'?(cn?'应用场景':'Applications'):(cn?'常见问题':'Frequently asked questions')
  const heading='## '+title
  const body=draft.value.body.trimEnd()
  const exists=body.split('\n').includes(heading)
  if(exists&&key!=='faq')return
  const part=key==='faq'?'### '+(cn?'问题':'Question')+'\n'+(cn?'回答':'Answer'):''
  if(exists){
    const next=body.indexOf('\n## ',body.indexOf(heading)+heading.length)
    const end=next<0?body.length:next
    draft.value.body=body.slice(0,end)+'\n\n'+part+body.slice(end)
  }else draft.value.body=[body,heading+'\n'+part].filter(Boolean).join('\n\n')
}
const categoryPage=route.name==='site-categories';
const contentPage=route.name==='site-content';
const currentTab=categoryPage||contentPage?tabs[0]:sitePages.find(p=>p.name===route.name)?.label || tabs[0];
const admin=true;
const tab = ref(""),
  rows = ref<any[]>([]),
  languages = ref<string[]>([]),
  lang = ref("en"),
  draft = ref<any>(),
  row = ref<any>(),
  page = ref<any>(),
  search = ref(""),
  ai = ref<any>(),
  jobs = ref<any[]>([]),
  kind = ref(categoryPage?'categories':contentPage?'articles':'products'),
  task = ref("translate"),
  setting = ref<string[]>([]),
  filter = ref(""),
  batch = ref<string[]>([]);
const types: Record<string, string> = {
  products: "产品",
  categories: "分类",
  articles: "文章",
  solutions: "应用方案",
  pages: "资料页面",
};
const history = ref<any[]>([]);
async function versions() {
  history.value = await call("admin/history/" + page.value.id);
}
const taskTitles:Record<string,string>={translate:'翻译',description:'产品描述',outline:'文章大纲',faq:'常见问题',seo:'搜索优化'};
const tasks = ["translate", "description", "outline", "faq", "seo"];
const labels: Record<string, string> = {
  title: "标题",
  summary: "摘要",
  body: "正文",
  seoTitle: "SEO 标题",
  seoDescription: "搜索描述",
  slug: "网址别名（留空自动生成）",
  author: "作者",
  source: "资料来源",
  alt: "图片说明",
};
const categoryFilter = ref<string>('');
const categoryParents = computed(() => new Map<string,string>(
  categories.value.map(c => [c.code, c.facts.category])
));
const categoryTree = computed(() => {
  function branch(parent: string): any[] {
    return categories.value
      .filter(c => (categoryParents.value.has(c.facts.category) ? c.facts.category : '') === parent)
      .map(c => ({value:c.code, label:categoryTitle(c), children:branch(c.code)}));
  }
  return branch('');
});
function matchesCategory(code: string) {
  if (!categoryFilter.value) return true;
  const seen = new Set<string>();
  while (code && !seen.has(code)) {
    if (code === categoryFilter.value) return true;
    seen.add(code);
    code = categoryParents.value.get(code) || '';
  }
  return false;
}
const list = computed(() =>
  rows.value.filter(
    (x) =>
      x.kind === kind.value &&
      !x.archived &&
      (x.kind !== "products" || matchesCategory(x.facts.category)) &&
      JSON.stringify([x.code, categoryPath(x.facts.category), x.facts, x.pages.map((p: any) => p.draft.title)])
        .toLowerCase()
        .includes(search.value.toLowerCase()) &&
      (!filter.value ||
        x.pages.some(
          (p: any) => p.lang === lang.value && p.state === filter.value,
        )),
  ),
);
const totals = computed(() => {
  const count = rows.value.length,
    valid = rows.value.filter(
      (x) => !["SPAM", "NEW"].includes(x.status),
    ).length,
    won = rows.value.filter((x) => x.status === "WON").length;
  return (
    "总询盘 " +
    count +
    " · 已跟进且非垃圾 " +
    valid +
    " · 成交 " +
    won +
    " · 成交率 " +
    (count ? (won * 100) / count : 0).toFixed(1) +
    "%"
  );
});

const newOnly=ref(false);
const filtered=computed(()=>tab.value===tabs[0] ? list.value : rows.value.filter(x=>(!newOnly.value||x.status==="NEW")&&JSON.stringify(x.payload||x).toLowerCase().includes(keyword.value.toLowerCase())));
const {page:current,pageSize,total,range,paged,reset}=usePager(filtered);
watch([kind,categoryFilter,keyword,newOnly,filter,search,lang],reset);
async function call(path:string,body?:any){
  const url='/site/'+path;
  if(path.startsWith('admin/files/')) return (await requestBlob(url)).blob;
  try { return await (body===undefined ? http.get(url) : http.post(url,body)); }
  catch (e:any) { if (!loading.value) toast(e.message,'error'); throw e; }
}
async function load(t:string){
  if(loading.value)return;
  loading.value=true;error.value='';lead.value=null;keyword.value='';batch.value=[];reset();
  try {
    if(t===tabs[4]) {tab.value=t;return;}
  tab.value = t;
  row.value = null;
  rows.value = [];
  batch.value = [];
  languages.value = await call("admin/languages");
  setting.value = [...languages.value];
  if(t===tabs[0]) templates.value=await call('admin/templates');
  if (t === tabs[2]) {
    const v = await call("admin/ai");
    jobs.value = v.jobs;
    ai.value = v.config || {
      models: [],
      budget: 5,
      glossary: "",
      routes: Object.fromEntries(
        tasks.map((k) => [k, { primary: "", backup: "", prompt: "" }]),
      ),
    };
  } else if (t !== tabs[3])
    rows.value = await call(
      "admin/" +
        ["entries", "inquiries", "", "", "users", "logs"][tabs.indexOf(t)],
    );

  } catch(e:any){error.value=e.message}
  finally{loading.value=false}
}
onMounted(async()=>{
  await load(currentTab);
  if(error.value)return;
  const focus=takeFocus();
  if(focus?.entry){
    const entry=rows.value.find(x=>x.id===focus.entry);
    if(entry){kind.value=entry.kind;lang.value=focus.lang;edit(entry);}
  }
  if(focus?.newOnly)newOnly.value=true;
});
const clone = (v: any) => JSON.parse(JSON.stringify(v));
const showPreview=ref(false);
const missingModel=computed(()=>{
  const code=row.value?.code?.trim().toUpperCase();
  return row.value?.kind==='products' && !!code && !draft.value?.title?.toUpperCase().includes(code);
});
const suggestedTitle=computed(()=>[row.value?.code?.trim().toUpperCase(),draft.value?.title?.trim()].filter(Boolean).join(' '));
const checklist=computed(()=>{
  const x=row.value,d=draft.value;
  if(!x||!d)return [];
  if(contentPage)return [
    ['内容代码',x.code.trim()],['页面标题',d.title.trim()],['摘要',d.summary.trim()],
    ['正文',d.body.trim()],['搜索标题',d.seoTitle],['搜索描述',d.seoDescription],
    ['正文图片关联',Array.from(d.body.matchAll(/!\[[^\]]*\]\(asset:([^)]+)\)/g)).every((m:any)=>x.facts.assets.includes(m[1]))]
  ];
  return [
    ['型号 / 代码',x.code.trim()],['页面标题',d.title.trim()&&!missingModel.value],
    ['摘要',d.summary.trim()],['正文',d.body.trim()],['分类',x.facts.category],['系列',x.facts.series],
    ['技术参数',x.facts.specs.length&&x.facts.specs.every(s=>s.name&&s.value)],
    ['公开资料',x.facts.assets.length],['搜索标题',d.seoTitle],['搜索描述',d.seoDescription],
    ['图片说明',d.alt],['资料来源',d.source]
  ];
});
function edit(x?: any) {
  added.clear();
  selectedType.value=x?.facts.productType||templates.value.series.find(s=>s.name===x?.facts.series)?.type||'';
  row.value = x
    ? clone(x)
    : {
        kind: kind.value,
        code: "",
        internal: { supplier: "", cost: "" },
        facts: {
          brand: "",
          category: "",
          series: "",
          specs: [],
          assets: [],
          related: [],
        },
        pages: [],
      };
  if (!x && kind.value==='products' && categoryFilter.value) row.value.facts.category=categoryFilter.value;
  if(categoryPage)row.value.facts.categoryName=categoryTitle(x)||'';
  selectLang(x ? lang.value : "en");
}
function selectLang(l: string) {
  history.value = [];
  lang.value = l;
  page.value = row.value.pages.find((p: any) => p.lang === l);
  draft.value = clone(
    page.value?.draft || {
      ...Object.fromEntries(Object.keys(labels).map((k) => [k, ""])),
      index: true,
      locked: [],
    },
  );
}
async function refresh(id: string) {
  await load(tabs[0]);
  if(error.value) throw Error(error.value);
  edit(rows.value.find((x) => x.id === id));
}
async function save() {
  const x = row.value,
    orig = rows.value.find((r) => r.id === x.id);
  if(categoryPage){
    if(!x.facts.categoryName?.trim())return toast('请输入分类名称','error');
    if(!x.code.trim())x.code='CAT-'+crypto.randomUUID().slice(0,8).toUpperCase();
    if(!draft.value.title.trim())draft.value.title=x.facts.categoryName;
  }
  const completed=missingModel.value;
  if(completed){
    if(suggestedTitle.value.length>400)return toast('补入型号后标题超过 400 个字符，请缩短标题','error');
    draft.value.title=suggestedTitle.value;
  }
  if(!x.code.trim()||!draft.value.title.trim())return toast('请填写代码和页面标题','error');
  let id = x.id;
  if (
    !orig ||
    JSON.stringify(x.facts) !== JSON.stringify(orig.facts) ||
    JSON.stringify(x.internal) !== JSON.stringify(orig.internal)
  ) {
    id = (await call("admin/entries", x)).id;
    const copy = clone(draft.value);
    await refresh(id);
    draft.value = copy;
  }
  await call("admin/draft/" + id + "/" + lang.value, {
    draft: draft.value,
    rev: page.value?.rev || 0,
    revision: row.value.revision,
  });
  await refresh(id);
  ElMessage.success(completed?'已补入型号并保存草稿，请提交审核':'草稿已保存');
}
async function action(op: string) {
  if(missingModel.value && ['submit','publish'].includes(op))
    return toast('请先保存草稿以补入型号，再提交审核','error');
  if (JSON.stringify(draft.value) !== JSON.stringify(page.value.draft))
    return toast('请先保存修改','error');
  await call("admin/workflow/" + page.value.id + "/" + op, {
    rev: page.value.rev,
  });
  await refresh(row.value.id);
}
async function run(ids: string[]) {
  for (const id of ids)
    await call("admin/ai/jobs", { id, lang: lang.value, task: task.value });
  ElMessage.success("任务已提交，请刷新查看结果");
}
const uploading = ref(false);
const fileInput = ref<HTMLInputElement | null>(null);
const assetPreviews = ref<Record<string, { url: string; type: string }>>({});
const assetLoading = new Set<string>();
const bodyImages=computed(()=>Object.fromEntries((row.value?.facts.assets||[])
  .filter((id:string)=>assetPreviews.value[id]?.type.startsWith('image/'))
  .map((id:string)=>[id,assetPreviews.value[id].url])));
const previewAsset = ref<{ id: string; url: string; type: string; index: number } | null>(null);

async function ensurePreview(id: string) {
  if (!id || assetPreviews.value[id] || assetLoading.has(id)) return;
  assetLoading.add(id);
  try {
    const blob = await call("admin/files/" + id);
    if (!row.value?.facts.assets.includes(id)) return;
    if (assetPreviews.value[id]?.url) return;
    assetPreviews.value = {
      ...assetPreviews.value,
      [id]: { url: URL.createObjectURL(blob), type: blob.type || "application/octet-stream" },
    };
  } catch {
    if (row.value?.facts.assets.includes(id))
      assetPreviews.value = { ...assetPreviews.value, [id]: { url: "", type: "error" } };
  } finally {
    assetLoading.delete(id);
  }
}

function guessType(file: File) {
  if (file.type) return file.type;
  const n = file.name.toLowerCase();
  if (n.endsWith(".png")) return "image/png";
  if (n.endsWith(".jpg") || n.endsWith(".jpeg")) return "image/jpeg";
  if (n.endsWith(".pdf")) return "application/pdf";
  if (n.endsWith(".webm")) return "video/webm";
  if (n.endsWith(".mov")) return "video/quicktime";
  if (n.endsWith(".mp4")) return "video/mp4";
  return "application/octet-stream";
}

async function upload(e: Event) {
  const input = e.target as HTMLInputElement;
  const files = [...(input.files || [])];
  input.value = "";
  if (!files.length || uploading.value || !row.value) return;
  uploading.value = true;
  let ok = 0, failed = 0;
  for (const file of files) {
    try {
      const f = new FormData();
      f.append("file", file);
      const { id } = await call("admin/files", f);
      row.value.facts.assets.push(id);
      if (!assetPreviews.value[id])
        assetPreviews.value = {
          ...assetPreviews.value,
          [id]: { url: URL.createObjectURL(file), type: guessType(file) },
        };
      ok++;
    } catch {
      failed++;
    }
  }
  uploading.value = false;
  if (failed) toast(ok ? `已上传 ${ok} 个，${failed} 个失败` : "上传失败，请检查文件类型和大小", "error");
  else toast(`已上传 ${ok} 个资料`, "ok");
}

async function openAsset(id: string) {
  await ensurePreview(id);
  const p = assetPreviews.value[id];
  if (!p?.url) return toast("该资料暂时无法预览", "error");
  previewAsset.value = {
    id,
    url: p.url,
    type: p.type,
    index: (row.value?.facts.assets.indexOf(id) || 0) + 1,
  };
}

function removeAsset(i: number) {
  if (!row.value) return;
  const [id] = row.value.facts.assets.splice(i, 1);
  if (id && assetPreviews.value[id]) {
    if (assetPreviews.value[id].url) URL.revokeObjectURL(assetPreviews.value[id].url);
    const next = { ...assetPreviews.value };
    delete next[id];
    assetPreviews.value = next;
  }
  if (previewAsset.value?.id === id) previewAsset.value = null;
}

watch(
  () => row.value?.facts?.assets,
  (ids) => {
    for (const id of ids || []) if (typeof id === "string") ensurePreview(id);
  },
  { immediate: true, deep: true },
);
watch(
  () => row.value,
  (v) => {
    if (v) return;
    previewAsset.value = null;
    for (const p of Object.values(assetPreviews.value)) if (p.url) URL.revokeObjectURL(p.url);
    assetPreviews.value = {};
  },
);
function download(data: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(data);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
function dump() {
  download(
    new Blob([
      JSON.stringify(tab.value === tabs[0] ? list.value : rows.value, null, 2),
    ]),
    "export.json",
  );
}
const pending = ref<any[]>([]);
async function preview(e: any) {
  pending.value = [];
  const data = await e.raw.text().then(JSON.parse).catch(()=>null);
  if (!Array.isArray(data) || data.some(x=>!x || typeof x !== 'object'))
    return toast('请选择从产品与内容列表导出的 JSON 数组','error');
  const seen = new Set(rows.value.map((x) => x.kind + ":" + x.code));
  pending.value = data.map((x: any, i: number) => {
    const key = x.kind + ":" + String(x.code).trim().toUpperCase();
    const problem =
      !x.code || !x.facts || !x.internal || !types[x.kind]
        ? "字段缺失"
        : seen.has(key)
          ? "重复"
          : "";
    seen.add(key);
    return { x, i: i + 1, problem };
  });
}
async function commit() {
  for (const p of pending.value.filter((v) => !v.problem)) {
    try {
      const { id } = await call("admin/entries", { ...p.x, id: undefined });
      p.problem = "主体已导入";
      const d = p.x.pages?.find((v: any) => v.lang === "en");
      if (d)
        await call("admin/draft/" + id + "/en", {
          draft: d.draft,
          rev: 0,
          revision: 1,
        });
    } catch (e: any) {
      p.problem += e.message;
    }
  }
  await load(tabs[0]);
}
async function confirmArchive(x: any) {
  if (await confirmDelete("归档 " + x.code + " 并下架全部语言？")) {
    await call("admin/archive/" + x.id, {});
    await load(tab.value);
  }
}
async function testModel(n: string) {
  await call("admin/ai/test/" + encodeURIComponent(n), {});
  ElMessage.success("连接成功");
}

</script>
<template>
<div class="wrap site">
  <div class="toolbar">
    <span class="muted">寰宇国际 · 液压设备</span>
    <span class="sp"></span><el-button :loading="loading" @click="load(tab)">刷新</el-button>
  </div>
  <div v-if="error" class="card panel"><p>{{error}}</p>
    <el-button type="primary" @click="load(tab)">重试</el-button>
    <el-button @click="navigate('settings')">设置与备份</el-button>
  </div>
  <div v-else-if="loading" class="card panel">正在载入站点数据…</div>
  <template v-else>
  <section v-if="tab===tabs[0]">
    <template v-if="!row">
      <div class="toolbar">
        <el-select v-if="contentPage" v-model="kind" style="width:126px"><el-option v-for="(v,k) in {articles:types.articles,solutions:types.solutions,pages:types.pages}" :value="k" :label="v"/></el-select>
        <el-tree-select v-if="kind==='products'" v-model="categoryFilter"
          :data="categoryTree" check-strictly default-expand-all clearable filterable
          :value-on-clear="''" placeholder="全部分类" aria-label="产品分类筛选"
          style="width:205px" no-data-text="请先在产品分类中新增分类" />
        <el-input clearable v-model="search" placeholder="搜索型号 / 标题 / 参数" style="width:230px"/>
        <el-select v-model="lang"><el-option v-for="l in languages" :value="l"/></el-select>
        <el-select v-model="filter"><el-option label="全部状态" value=""/><el-option v-for="s in ['DRAFT','REVIEW','LIVE']" :value="s" :label="states[s]"/></el-select>
        <span class="sp"></span><el-button @click="csv">导出 CSV</el-button><el-button @click="dump">导出 JSON</el-button>
        <el-button type="primary" @click="edit()">＋ 新增{{types[kind]}}</el-button>
      </div>
      <div class="card">
        <div class="hd"><h3>{{types[kind]}}列表</h3><span class="hint">共 {{total}} 条</span></div>
        <el-table class="tbl" :data="paged" row-key="id" empty-text="暂无符合条件的记录" @selection-change="v=>batch=v.map(x=>x.id)">
          <el-table-column type="selection" reserve-selection width="42"/>
          <el-table-column :label="categoryPage?'分类名称':'型号 / 代码'" :formatter="x=>categoryPage?categoryTitle(x):x.code" min-width="155"/>
          <el-table-column :label="categoryPage?'上级分类 / 代码':'分类 / 系列'" min-width="148"><template #default="{row:x}">{{[categoryPath(x.facts.category)||(categoryPage?'顶级分类':''),categoryPage?x.code:x.facts.series].filter(Boolean).join(' · ')||'—'}}</template></el-table-column>
          <el-table-column label="语言与发布状态" min-width="180"><template #default="{row:x}">
            <el-tag v-for="p in x.pages" :type="p.state==='LIVE'?'success':p.state==='REVIEW'?'warning':'info'" size="small">{{p.lang}} · {{states[p.state]||p.state}} {{p.lang!=='en' && p.sourceRev!==x.pages.find(v=>v.lang==='en')?.rev?'源文已变':''}}</el-tag>
            <span v-if="!x.pages.length">未建文案</span>
          </template></el-table-column>
          <el-table-column label="官网索引设置" min-width="166">
            <template #default="{row:x}">
              <span v-if="!x.pages.length" class="muted">未发布</span>
              <div v-for="p in x.pages" :key="p.id" class="index-setting">
                <template v-if="p.path && p.live && !x.archived && languages.includes(p.lang)">
                  <el-tag size="small" :type="p.live.index?'success':'warning'">
                    {{p.lang}} · {{p.live.index?'允许索引':'禁止索引'}}
                  </el-tag>
                  <small v-if="p.live.index!==p.draft.index" class="muted">待发布后{{p.draft.index?'允许':'禁止'}}</small>
                </template>
                <el-tag v-else type="info" size="small">{{p.lang}} · {{p.path?'未开放':'未发布'}}</el-tag>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="320"><template #default="{row:x}">
            <el-button link type="primary" @click="edit(x)">编辑 / 审核</el-button>
            <el-button link v-if="x.kind==='products'" type="primary" @click="transfer(x,'product')">带入报价</el-button>
            <el-button link @click="edit(x);row.id=null;row.code='';row.pages=[];page=null;draft.slug=''">复制</el-button>
            <el-button link type="danger" @click="confirmArchive(x)">归档</el-button>
          </template></el-table-column>
        </el-table>
        <PagePager v-model:page="current" v-model:page-size="pageSize" :total="total" :range="range"/>
      </div>
      <el-collapse class="card site-fold">
        <el-collapse-item title="批量导入与 AI 任务">
          <div class="site-row">
            <el-upload accept=".json" :auto-upload="false" :show-file-list="false" :on-change="preview"><el-button>选择 JSON 文件</el-button></el-upload>
            <el-button :disabled="!pending.length" @click="commit">导入可用行</el-button>
            <span class="muted">导入内容及英文草稿</span>
          </div>
          <p v-for="p in pending">{{p.i}} · {{p.x.code}} {{p.problem || '可导入'}}</p>
          <div class="site-row">
            <el-select v-model="task"><el-option v-for="v in tasks" :value="v" :label="taskTitles[v]"/></el-select>
            <el-button :disabled="!batch.length" @click="run(batch)">生成 {{lang}} 草稿（已选 {{batch.length}} 条）</el-button>
          </div>
        </el-collapse-item>
      </el-collapse>
    </template>
        <template v-else>
          <div class="site-row">
            <el-button @click="row = null">← 列表</el-button
            ><strong>{{ types[row.kind] }}</strong
            ><el-input
              v-model="row.code"
              :disabled="!!row.id"
              :placeholder="categoryPage?'分类代码（留空自动生成）':'唯一型号或代码'"
            /><el-button @click="showPreview=true">预览与检查</el-button><el-button type="primary" @click="save">保存草稿</el-button>
          </div>
          <section class="card panel">
            <h3>共享参数</h3><p class="muted">变更后各语言需重新审核</p>
            <el-form label-position="top" class="site-grid">
              <el-form-item v-if="categoryPage" required label="分类名称"><el-input v-model.trim="row.facts.categoryName" placeholder="例如：液压泵"/></el-form-item>
              <el-form-item v-if="!contentPage" :label="categoryPage?'上级分类（可选）':'产品分类'">
                <el-select v-model="row.facts.category" filterable clearable :value-on-clear="''" :placeholder="categoryPage?'不选择即为顶级分类':'请选择产品分类'" @change="!categoryPage&&switchTemplate('category')">
                  <el-option v-for="c in choices" :key="c.code" :value="c.code" :label="c.label"/>
                </el-select>
              </el-form-item>
              <template v-if="row.kind==='products'">
                <el-form-item label="产品类型">
                  <el-select v-model="selectedType" filterable clearable :value-on-clear="''" placeholder="选择产品类型" @change="switchTemplate('type')">
                    <el-option v-for="t in availableTypes" :key="t.name" :value="t.name"/>
                  </el-select>
                </el-form-item>
                <el-form-item label="产品系列">
                  <el-select v-model="row.facts.series" filterable clearable :value-on-clear="''" :disabled="!selectedType" placeholder="选择产品系列" @change="switchTemplate('series')">
                    <el-option v-for="s in availableSeries" :key="s.name" :value="s.name"/>
                  </el-select>
                </el-form-item>
                <el-form-item label="品牌"><el-input v-model="row.facts.brand"/></el-form-item>
              </template>
            </el-form>
            <template v-if="row.kind==='products'">
            <el-divider content-position="left">技术参数</el-divider>
            <div class="site-row">
              <el-button :disabled="!selectedType" @click="applyTemplate">补充模板参数</el-button>
              <span class="muted">选择系列后自动加载默认值，保留手动修改的参数</span>
            </div>
            <div v-for="(s, i) in row.facts.specs" class="spec-row">
              <el-input v-model="s.name" placeholder="参数" /><el-input
                v-model="s.value"
                placeholder="值"
              /><el-input v-model="s.unit" placeholder="单位" /><el-button
                @click="row.facts.specs.splice(i, 1)"
              >
                移除
              </el-button>
            </div>
            <div class="site-row"><el-button
              @click="
                row.facts.specs.push(
                  ...['Motor power', 'Tank capacity', 'Flow'].map(
                    (name, i) => ({
                      name,
                      value: '',
                      unit: ['kW', 'L', 'L/min'][i],
                    }),
                  ),
                )
              "
            >
              添加液压站模板
            </el-button>
            <el-button
              @click="row.facts.specs.push({ name: '', value: '', unit: '' })"
            >
              + 参数</el-button
            ><el-button
              @click="
                row.facts.specs.push(
                  ...[
                    'Displacement',
                    'Pressure',
                    'Speed',
                    'Rotation',
                    'Shaft',
                    'Ports',
                  ].map((name, i) => ({
                    name,
                    value: '',
                    unit: ['cm³/rev', 'bar', 'rpm'][i] || '',
                  })),
                )
              "
            >
              添加泵参数模板
            </el-button>
            </div></template><p>关联内容</p>
            <el-select multiple filterable v-model="row.facts.related"
              ><el-option v-for="x in rows" :value="x.code" :label="x.code"
            /></el-select>
            <p>公开资料 · 图片 JPG / PNG · PDF · 视频 MP4 / WEBM / MOV（可批量选择，点击缩略图预览；视频最大 50MB）</p>
            <div class="site-row">
              <input ref="fileInput" class="asset-input" type="file" multiple accept=".jpg,.jpeg,.png,.pdf,.mp4,.webm,.mov" @change="upload">
              <el-button :loading="uploading" @click="fileInput?.click()">{{ uploading ? "上传中…" : "上传资料" }}</el-button>
              <span class="muted" v-if="row.facts.assets.length">共 {{ row.facts.assets.length }} 个</span>
            </div>
            <div v-if="row.facts.assets.length" class="asset-grid">
              <div v-for="(a,i) in row.facts.assets" :key="a" class="asset-card">
                <button type="button" class="asset-thumb" :title="'点击预览 资料 '+(i+1)" @click="openAsset(a)">
                  <video v-if="assetPreviews[a]?.url && assetPreviews[a].type.startsWith('video/')" :src="assetPreviews[a].url + '#t=0.1'" muted playsinline preload="metadata"></video>
                  <img v-else-if="assetPreviews[a]?.url && assetPreviews[a].type.startsWith('image/')" :src="assetPreviews[a].url" :alt="'资料 '+(i+1)">
                  <span v-else>{{ assetPreviews[a]?.type === 'error' ? '无法预览' : assetPreviews[a]?.url ? (assetPreviews[a].type.includes('pdf') ? 'PDF' : '文件') : '加载中…' }}</span>
                  <span v-if="assetPreviews[a]?.type.startsWith('video/')" class="asset-play" aria-hidden="true"><svg viewBox="0 0 24 24" width="11" height="11" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg></span>
                </button>
                <button type="button" class="asset-del" aria-label="移除资料" @click="removeAsset(i)">×</button>
                <span class="asset-no">{{ i+1 }}</span>
              </div>
            </div>
          </section>
          <section class="card panel">
            <div class="site-row">
              <el-button
                v-for="l in languages"
                :disabled="!row.id && l !== 'en'"
                :type="lang === l ? 'primary' : 'default'"
                @click="selectLang(l)"
              >
                {{ l }}
              </el-button>
            </div>
            <p>{{ states[page?.state] || '未保存' }} {{ page?.path }}</p>
            <el-collapse v-if="page" @change="v=>v.length && versions()"><el-collapse-item title="最近 50 个版本">
              <p v-for="v in history" :key="v.id">{{v.time}} · {{v.actor}} · {{v.action}}
                <el-button @click="draft=clone(v.snapshot)">载入编辑器</el-button>
              </p>
            </el-collapse-item></el-collapse>
            <div class="site-grid">
            <div v-for="(label,k) in labels" :key="k" :class="{spanAll:k==='title'||k==='body'||k==='summary'}">
              <div class="field-title">{{label}}
                <el-checkbox-group v-model="draft.locked"><el-checkbox :value="k">AI 锁定</el-checkbox></el-checkbox-group>
              </div>
              <p v-if="lang !== 'en'" class="muted">
                {{ row.pages.find((v: any) => v.lang === "en")?.draft[k] }}
              </p>
              <MarkdownEditor v-if="contentPage && k==='body'" :key="lang" v-model="draft.body" :images="bodyImages"/>
              <el-input type="textarea"
                v-else-if="k === 'body' || k === 'summary'"
                :rows="k === 'body' ? 8 : 2"
                v-model="draft[k]"
              /><el-input v-else class="wide" v-model="draft[k]" :placeholder="categoryPage&&k==='title'?'留空使用分类名称':''" />
              <div v-if="categoryPage&&k==='body'" class="site-row">
                <el-button size="small" @click="addCategorySection('guide')">添加选型指南</el-button>
                <el-button size="small" @click="addCategorySection('apps')">添加应用场景</el-button>
                <el-button size="small" @click="addCategorySection('faq')">添加问答</el-button>
                <span class="muted">保留 ## 章节和 ### 问题标记，发布前请替换问题和回答。</span>
              </div>
              <p v-if="k==='title' && missingModel" class="muted">保存时将自动补入型号：{{suggestedTitle}}</p>
            </div>
            </div>
            <el-checkbox v-model="draft.index">允许索引</el-checkbox>
            <div class="muted">发布后生效。允许索引的页面会加入站点地图，实际收录由搜索引擎决定。测试内容请取消勾选。</div>
            <div class="site-row">
              <el-button @click="save">{{missingModel?'补入型号并保存草稿':'保存草稿'}}</el-button
              ><el-button v-if="!missingModel && page?.state === 'DRAFT'" @click="action('submit')">
                提交审核</el-button
              ><template
                v-if="
                  page?.state === 'REVIEW' &&
                  (admin)
                "
                ><el-button v-if="!missingModel" type="primary" @click="action('publish')">
                  批准并发布</el-button
                ><el-button @click="action('reject')">退回</el-button></template
              ><el-button v-if="page?.path" @click="action('unpublish')">
                下架
              </el-button>
            </div>
          </section></template
        >
      </section>

  <section v-if="tab===tabs[1]">
    <div class="toolbar"><el-checkbox v-model="newOnly">仅待回复</el-checkbox><el-input v-model="keyword" placeholder="搜索客户、邮箱或型号" clearable style="width:245px"/><span class="sp"/><el-button @click="dump">导出 JSON</el-button></div>
    <div class="card">
      <div class="hd"><h3>网站询盘</h3><span class="hint">{{totals}}</span></div>
      <el-table class="tbl" :data="paged" empty-text="暂无询盘">
        <el-table-column label="客户" min-width="190"><template #default="{row:x}"><b>{{x.payload.company||x.payload.name}}</b><div class="muted">{{x.payload.email}}</div></template></el-table-column>
        <el-table-column prop="payload.country" label="国家" width="100"/>
        <el-table-column label="型号 / 数量" min-width="140"><template #default="{row:x}"><div v-for="l in x.payload.lines">{{l.model}} × {{l.qty}}</div></template></el-table-column>
        <el-table-column label="状态" width="95"><template #default="{row:x}"><el-tag size="small">{{states[x.status]}}</el-tag></template></el-table-column>
        <el-table-column label="操作" width="280"><template #default="{row:x}">
          <el-button link type="primary" @click="lead=clone(x)">查看跟进</el-button>
          <template v-if="x.status!=='SPAM'"><el-button link type="primary" @click="transfer(x,'customer')">转入客户</el-button>
          <el-button link type="primary" @click="transfer(x,'quote')">带入报价</el-button></template>
        </template></el-table-column>
      </el-table>
      <PagePager v-model:page="current" v-model:page-size="pageSize" :total="total" :range="range"/>
    </div>
    <BaseModal v-if="lead" title="询盘跟进" hide-footer @close="lead=null">
      <div v-for="x in [lead]">
          <b
            >{{ x.payload.company }} · {{ x.payload.name }} ·
            {{ x.payload.country }}</b
          >
          <p>{{ x.id }} · {{ x.payload.email }} · {{ x.created }}</p>
          <p v-for="l in x.payload.lines">{{ l.model }} × {{ l.qty }}</p>
          <p>{{ x.payload.message }}</p>
          <small
            >{{ x.payload.source }} · {{ x.payload.utm?.source }} · 邮件
            {{ x.mail }}</small
          >
          <el-button
            v-if="x.payload.attachment"
            @click="
              call('admin/files/' + x.payload.attachment).then((b) =>
                download(b, x.id),
              )
            "
          >
            下载附件
          </el-button>
          <p v-for="n in x.notes">{{ n.time }} {{ n.actor }} · {{ n.body }}</p>
          <div class="site-row">
            <el-select v-model="x.status" placeholder="跟进状态">
              <el-option v-for="k in ['NEW','CONTACTED','QUALIFIED','QUOTED','NEGOTIATING','WON','LOST','SPAM']" :value="k" :label="states[k]"/>
            </el-select>
            <el-input v-model="x.owner" placeholder="负责人"/>
            <el-input type="textarea" v-model="x.note" placeholder="跟进备注" :rows="3"/><el-button
              @click="
                call('admin/inquiries/' + x.id, {
                  owner: x.owner || '',
                  status: x.status,
                  note: x.note || '',
                }).then(() => load(tab))
              "
            >
              保存跟进
            </el-button>
          </div>
        </div>

    </BaseModal>
  </section>
      <section v-if="tab === tabs[2] && ai" class="card panel">
        <h3>模型与凭据</h3>
        <el-form v-for="(m,i) in ai.models" :key="i" label-position="top" class="site-grid model-form">
          <el-form-item label="模型别名"><el-input v-model="m.name"/></el-form-item>
          <el-form-item label="服务商"><el-select v-model="m.provider"><el-option v-for="v in ['OpenAI','Gemini','DeepSeek']" :value="v"/></el-select></el-form-item>
          <el-form-item label="模型 ID"><el-input v-model="m.model"/></el-form-item>
          <el-form-item label="密钥"><el-input type="password" show-password placeholder="留空保留原密钥" v-model="m.key"/></el-form-item>
          <el-form-item label="每百万 Token 估价"><el-input-number v-model="m.rate" :min="0" :controls="false"/></el-form-item>
          <div class="site-row"><el-switch v-model="m.enabled" active-text="启用"/><el-button @click="testModel(m.name)">测试已保存模型</el-button></div>
        </el-form>
        <el-button
          @click="
            ai.models.push({
              name: '',
              provider: 'OpenAI',
              key: '',
              enabled: true,
              model: '',
              rate: 0,
            })
          "
        >
          ＋ 模型
        </el-button>
        <el-divider content-position="left">任务路由</el-divider>
        <div v-for="k in tasks" :key="k" class="task-row">
          <b>{{taskTitles[k]}}</b>
          <el-select v-for="field in ['primary','backup']" :key="field" v-model="ai.routes[k][field]" filterable allow-create default-first-option clearable :placeholder="field==='primary'?'主模型':'备用模型'">
            <el-option v-for="m in ai.models.filter(m=>m.name)" :value="m.name"/>
          </el-select>
          <el-input v-model="ai.routes[k].prompt" placeholder="生成要求"/>
        </div>
        <el-form label-position="top" class="site-grid">
          <el-form-item label="术语表"><el-input type="textarea" v-model="ai.glossary"/></el-form-item>
          <el-form-item label="24 小时预算"><el-input-number :min="0" v-model="ai.budget"/></el-form-item>
        </el-form>
        <el-button type="primary" @click="call('admin/ai',ai).then(()=>load(tab))">保存配置</el-button>
        <p v-for="j in jobs">
          {{ j.created }} · {{ j.input.task }} · {{ j.input.lang }} ·
          {{ j.state }} {{ j.result }}
          <el-button
            v-if="j.state === 'FAILED'"
            @click="call('admin/ai/retry/' + j.id, {}).then(() => load(tab))"
          >
            重试
          </el-button>
        </p>
      </section>
      <div v-if="tab === tabs[3]" class="card panel">
        <h3>启用语言</h3><p class="muted">英语始终启用。可选择或输入其他语言代码。</p>
        <div class="site-row">
          <el-select multiple filterable allow-create default-first-option v-model="setting" style="width:min(100%,540px)">
            <el-option v-for="code in ['en','zh','id','vi','th','es','fr','de']" :value="code" :disabled="code==='en'"/>
          </el-select>
          <el-button type="primary" @click="call('admin/languages',setting).then(()=>load(tab))">保存语言</el-button>
        </div>
      </div>
  <div class="card panel" v-if="tab===tabs[4]"><h3>工作台管理员</h3><p>独立站沿用当前 SOHO 账号和登录会话。退出工作台后，站点管理权限同时失效。</p><el-button @click="navigate('settings')">进入设置与备份</el-button></div>
      <div class="card panel" v-if="tab === tabs[5]">
        <el-table class="tbl" :data="paged" empty-text="暂无操作记录">
          <el-table-column type="expand"><template #default="{row:x}"><pre class="snapshot">{{JSON.stringify(x.snapshot,null,2)}}</pre></template></el-table-column>
          <el-table-column label="时间" width="180"><template #default="{row:x}">{{new Date(x.time).toLocaleString()}}</template></el-table-column>
          <el-table-column label="操作人" prop="actor" min-width="176"/>
          <el-table-column label="操作" prop="action" min-width="130"/>
          <el-table-column label="对象" prop="target" min-width="185" show-overflow-tooltip/>
        </el-table>
        <PagePager v-model:page="current" v-model:page-size="pageSize" :total="total" :range="range"/>
      </div>
  </template>
    <BaseModal v-if="showPreview&&row" title="内容预览与发布检查" wide hide-footer @close="showPreview=false">
      <ContentPreview v-if="contentPage" :draft="draft" :lang="lang" :kind="row.kind" :code="row.code" :images="bodyImages"/>
      <template v-else>
      <h3>{{draft.title||row.code}}</h3><p>{{draft.summary}}</p>
      <el-descriptions :column="2" border v-if="row.facts.specs.length"><el-descriptions-item v-for="s in row.facts.specs" :label="s.name">{{s.value}} {{s.unit}}</el-descriptions-item></el-descriptions>
      <p style="white-space:pre-wrap">{{draft.body}}</p>
      <el-divider>搜索结果预览</el-divider><b>{{draft.seoTitle||draft.title}}</b><p>{{draft.seoDescription||draft.summary}}</p>
      </template>
      <el-divider>内容完整性检查</el-divider>
      <div class="site-grid"><div v-for="[label,ok] in checklist"><el-tag :type="ok?'success':'warning'">{{ok?'通过':'请核对'}}</el-tag> {{label}}</div></div>
      <p class="muted">检查仅提示当前草稿的填写情况，发布仍需通过服务端审核。</p>
    </BaseModal>
    <BaseModal v-if="inquiry" title="确认转入客户跟进" :ok-text="candidates.length ? '关联并归档' : '新建客户并归档'" @close="!busy && (inquiry=null)" @ok="importCustomer">
      <h3>{{ inquiry.company || inquiry.name }}</h3>
      <p>{{ inquiry.name }} · {{ inquiry.country }} · {{ inquiry.email }}</p>
      <p class="summary">{{ inquiry.summary }}</p>
      <template v-if="candidates.length">
        <p>发现同邮箱客户。仅追加询盘记录，保留原档案及跟进计划。</p>
        <el-select v-model="selected" placeholder="选择匹配客户">
          <el-option v-for="c in candidates" :key="c.id" :value="c.id" :label="[c.company,c.name,c.country,c.id].join(' · ')" />
        </el-select>
      </template>
      <p v-else>将按意向客户建档，首次跟进日期设为今天。</p>
    </BaseModal>
    <BaseModal v-if="previewAsset" :title="'资料预览' + (previewAsset.index ? ' · 第 ' + previewAsset.index + ' 张' : '')" wide hide-footer @close="previewAsset=null">
      <video v-if="previewAsset.url && previewAsset.type.startsWith('video/')" :src="previewAsset.url" class="asset-preview-video" controls playsinline preload="metadata"></video>
      <img v-else-if="previewAsset.url && previewAsset.type.startsWith('image/')" :src="previewAsset.url" class="asset-preview-img" alt="资料预览">
      <iframe v-else-if="previewAsset.url && previewAsset.type.includes('pdf')" :src="previewAsset.url" class="asset-preview-pdf" title="PDF 预览"></iframe>
      <p v-else class="muted">该资料暂时无法在线预览。</p>
    </BaseModal>
    <SaveQuoteModal v-if="quoteDraft" :draft="quoteDraft" @close="quoteDraft=null" />

</div>
</template>
<style scoped>
.site .panel {padding:14px;margin:10px 0;overflow-wrap:anywhere}
.site .site-row{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:12px 0}
.site .site-row>.el-button+.el-button{margin-left:0}
.site .site-row>.el-input,.site .site-row>.el-select{width:210px;max-width:100%}
.site .muted,.site small{color:var(--mut);font-size:12px}
.site p{margin:9px 0;line-height:1.6;overflow-wrap:anywhere}
.site h3{font-size:14px;color:var(--pri)}
.site .el-tag{margin:2px}
.site-grid,.spec-row,.task-row{display:grid;gap:10px 16px;align-items:center;margin:12px 0;grid-template-columns:repeat(auto-fit,minmax(min(100%,250px),1fr))}
.site-grid>*{min-width:0}
.site-grid .el-form-item{margin:0}
.site-grid .el-input-number{width:100%}
.site-grid :deep(.el-form-item__label){color:var(--mut);font-size:12px;margin-bottom:5px}
.field-title{display:flex;align-items:center;justify-content:space-between;font-size:13px}
.spanAll{grid-column:1/-1}
.spec-row{grid-template-columns:2fr 1fr 1fr auto}
.task-row{grid-template-columns:84px minmax(120px,1fr) minmax(120px,1fr) 2fr}
.site-fold{margin:12px 0;padding:0 14px}
.site-fold :deep(.el-collapse-item__header){border:0;font-weight:600}
.snapshot{padding:14px;white-space:pre-wrap;overflow-wrap:anywhere}
.site .card{min-width:0;overflow:hidden}
.site .toolbar>*{max-width:100%}
.site .model-form{padding:12px;border:1px solid var(--bd2);border-radius:8px}
@media(max-width:960px){
 .task-row,.spec-row{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
 .task-row b,.task-row .el-input{grid-column:1/-1}
 .site .toolbar .sp{display:none}
 .site .toolbar .el-button+.el-button{margin-left:0}
 .site .site-row>.el-input,.site .site-row>.el-select{width:100%}
 .site .hd{flex-wrap:wrap}
}
.asset-input{display:none}
.asset-grid{display:flex;flex-wrap:wrap;gap:10px;margin:12px 0}
.asset-card{position:relative;width:96px}
.asset-thumb{display:flex;align-items:center;justify-content:center;width:96px;height:72px;padding:0;border:1px solid #dce3eb;border-radius:6px;overflow:hidden;background:#f1f5f9;cursor:pointer;color:var(--mut);font-size:12px}
.asset-thumb img{width:100%;height:100%;object-fit:cover;display:block}
.asset-thumb video{width:100%;height:100%;object-fit:cover;display:block;background:#0b1622}
.asset-thumb{position:relative}
.asset-play{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:26px;height:26px;border-radius:50%;background:#061d30cc;color:#fff;display:grid;place-items:center;pointer-events:none}
.asset-play svg{margin-left:2px}
.asset-thumb:hover{border-color:var(--pri)}
.asset-del{position:absolute;top:-7px;right:-7px;width:20px;height:20px;line-height:1;padding:0;border-radius:50%;border:0;background:#d9534f;color:#fff;cursor:pointer;font-size:13px}
.asset-no{position:absolute;left:4px;bottom:4px;font-size:10px;line-height:1;background:#00000080;color:#fff;padding:2px 4px;border-radius:3px;pointer-events:none}
.asset-preview-img{display:block;max-width:100%;max-height:75vh;margin:0 auto;border-radius:4px}
.asset-preview-video{display:block;width:100%;max-height:75vh;margin:0 auto;background:#000;border-radius:4px}
.asset-preview-pdf{display:block;width:100%;height:75vh;border:0}
</style>

<style scoped>
.index-setting{display:flex;gap:4px;align-items:center;flex-wrap:wrap}
.index-setting + .index-setting{margin-top:4px}
</style>
