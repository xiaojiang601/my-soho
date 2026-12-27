<script setup lang="ts">
import { embedded, ready, transfer } from './desk';
ready();
const english = ref(localStorage.adminLang === "en");
function toggle() {
  english.value = !english.value;
  localStorage.adminLang = english.value ? "en" : "zh";
}
const reload = () => window.location.reload();
import { ref, computed } from "vue";
import { ElMessage } from "element-plus";
const api = import.meta.env.VITE_API || "http://localhost:4000/api/v1";
const user = ref<any>(),
  email = ref(""),
  password = ref(""),
  tab = ref(""),
  rows = ref<any[]>([]),
  languages = ref<string[]>([]),
  lang = ref("en"),
  draft = ref<any>(),
  row = ref<any>(),
  page = ref<any>(),
  search = ref(""),
  ai = ref<any>(),
  jobs = ref<any[]>([]),
  kind = ref("products"),
  task = ref("translate"),
  setting = ref(""),
  filter = ref(""),
  batch = ref<string[]>([]);
const types: Record<string, string> = {
  products: "产品",
  categories: "分类",
  articles: "文章",
  solutions: "应用方案",
  pages: "资料页面",
};
const tabs = [
  "内容管理",
  "询盘跟进",
  "AI 中心",
  "语言配置",
  "用户权限",
  "审计日志",
];
const roles = [
  "SUPER_ADMIN",
  "ADMIN",
  "PRODUCT_MANAGER",
  "CONTENT_EDITOR",
  "TRANSLATOR",
  "REVIEWER",
  "SALES",
];
const admin = computed(() => roles.slice(0, 2).includes(user.value?.role));
const menu = computed(() =>
  admin.value ? tabs : user.value?.role === "SALES" ? [tabs[1]] : [tabs[0]],
);
const history = ref<any[]>([]);
async function versions() {
  history.value = await call("admin/history/" + page.value.id);
}
const tasks = ["translate", "description", "outline", "faq", "seo"];
const account = ref({ email: "", role: "SALES", active: true, password: "" });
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
const list = computed(() =>
  rows.value.filter(
    (x) =>
      x.kind === kind.value &&
      !x.archived &&
      JSON.stringify([x.code, x.facts, x.pages.map((p: any) => p.draft.title)])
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
const channel = computed(() => {
  const stats: Record<string, number> = Object.create(null);
  for (const x of rows.value) {
    const k = x.payload.utm.source || x.payload.referrer || "直接 / 未识别";
    stats[k] = (stats[k] || 0) + 1;
  }
  return stats;
});
let refreshing: Promise<any> | undefined;
async function call(path: string, body?: any, retry = true): Promise<any> {
  const file = body instanceof FormData;
  const res = await fetch(api + "/" + path, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      Authorization: "Bearer " + (user.value?.access || ""),
      ...(!file && body !== undefined
        ? { "Content-Type": "application/json" }
        : {}),
    },
    body: file ? body : JSON.stringify(body),
  });
  if (res.status === 401 && user.value && retry) {
    refreshing ??= call(
      "auth/refresh",
      { refresh: user.value.refresh },
      false,
    ).finally(() => (refreshing = undefined));
    user.value = await refreshing;
    return call(path, body, false);
  }
  if (!res.ok) {
    if (res.status === 401) user.value = null;
    throw Error((await res.json()).message);
  }
  return path.startsWith("admin/files/") ? res.blob() : res.json();
}
async function login() {
  user.value = await call("auth/login", {
    email: email.value,
    password: password.value,
  });
  password.value = "";
  await load(menu.value[0]);
}
async function load(t: string) {
  tab.value = t;
  row.value = null;
  rows.value = [];
  batch.value = [];
  languages.value = await call("admin/languages");
  setting.value = languages.value.join(",");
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
}
const clone = (v: any) => JSON.parse(JSON.stringify(v));
function edit(x?: any) {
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
  edit(rows.value.find((x) => x.id === id));
}
async function save() {
  const x = row.value,
    orig = rows.value.find((r) => r.id === x.id);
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
  ElMessage.success("草稿已保存");
}
async function action(op: string) {
  if (JSON.stringify(draft.value) !== JSON.stringify(page.value.draft))
    throw Error("请先保存修改");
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
async function upload(e: any) {
  const f = new FormData();
  f.append("file", e.target.files[0]);
  row.value.facts.assets.push((await call("admin/files", f)).id);
}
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
  const data = JSON.parse(await e.target.files[0].text());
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
  if (confirm("归档 " + x.code + " 并下架全部语言？")) {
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
  <form v-if="!user" class="panel login" @submit.prevent="login">
    <small>HYDRAULIC GLOBAL / CMS</small>
    <h1>运营后台</h1>
    <input
      v-model="email"
      required
      type="email"
      placeholder="管理员邮箱"
    /><input
      v-model="password"
      required
      type="password"
      placeholder="密码"
    /><button class="primary">登录</button>
  </form>
  <div v-else class="shell">
    <aside class="side">
      <div class="brand">HYDRAULIC<br />GLOBAL</div>
      <nav class="nav">
        <button
          v-for="(v, i) in menu"
          :class="{ on: tab === v }"
          @click="load(v)"
        >
          {{
            english
              ? ["Content", "Inquiries", "AI", "Languages", "Users", "Audit"][
                  tabs.indexOf(v)
                ]
              : v
          }}
        </button>
      </nav>
    </aside>
    <main class="main">
      <div class="top">
        <h1>
          {{
            english
              ? ["Content", "Inquiries", "AI", "Languages", "Users", "Audit"][
                  tabs.indexOf(tab)
                ]
              : tab
          }}
        </h1>
        <button @click="toggle">导航 EN / 中文</button
        ><span
          >{{ user.email }} · {{ user.role }}
          <button @click="load(tab)">刷新</button>
          <button @click="call('auth/logout', {}).finally(reload)">
            退出
          </button></span
        >
      </div>
      <section v-if="tab === tabs[0]">
        <template v-if="!row">
          <div class="bar">
            <button
              v-for="(v, k) in types"
              :class="{ primary: k === kind }"
              @click="kind = k"
            >
              {{ v }}
            </button>
          </div>
          <div class="bar">
            <input v-model="search" placeholder="型号 / 标题 / 参数" /><select
              v-model="lang"
            >
              <option v-for="l in languages">{{ l }}</option></select
            ><select v-model="filter">
              <option value="">全部状态</option>
              <option v-for="s in ['DRAFT', 'REVIEW', 'LIVE']">
                {{ s }}
              </option></select
            ><button @click="edit()" class="primary">
              ＋ 新增{{ types[kind] }}</button
            ><button @click="dump">导出 JSON</button>
          </div>
          <details class="panel" v-if="admin">
            <summary>批量导入 / AI 任务</summary>
            <p>使用导出的 JSON，导入主体及英文草稿</p>
            <input type="file" accept=".json" @change="preview" />
            <p v-for="p in pending">
              {{ p.i }} · {{ p.x.code }} {{ p.problem || "可导入" }}
            </p>
            <button @click="commit">导入可用行</button
            ><select v-model="task">
              <option v-for="v in tasks">{{ v }}</option></select
            ><button @click="run(batch)">为选中内容生成 {{ lang }} 草稿</button>
          </details>
          <div class="panel">
            <p>{{ list.length }} 条记录</p>
            <div class="line" v-for="x in list">
              <input type="checkbox" v-model="batch" :value="x.id" /><b>{{
                x.code
              }}</b
              ><span>{{ x.facts.category }} {{ x.facts.series }}</span
              ><span v-for="p in x.pages"
                >{{ p.lang }} · {{ p.state }} {{ p.path ? "●" : "" }}
                {{
                  p.lang !== "en" &&
                  p.sourceRev !== x.pages.find((v: any) => v.lang === "en")?.rev
                    ? "源文已变"
                    : ""
                }}</span
              ><button v-if="embedded && x.kind==='products'" @click="transfer(x,'product')">带入报价</button><button @click="edit(x)">编辑 / 审核</button
              ><button
                @click="
                  edit(x);
                  row.id = null;
                  row.code = '';
                  row.pages = [];
                  page = null;
                  draft.slug = '';
                "
              >
                复制</button
              ><button v-if="admin" @click="confirmArchive(x)">归档</button>
            </div>
          </div>
        </template>
        <template v-else>
          <div class="bar">
            <button @click="row = null">← 列表</button
            ><strong>{{ types[row.kind] }}</strong
            ><input
              v-model="row.code"
              :disabled="!!row.id"
              placeholder="唯一型号或代码"
            /><button class="primary" @click="save">保存草稿</button>
          </div>
          <details class="panel" open>
            <summary>共享参数 · 变更后各语言需重新审核</summary>
            <div class="bar">
              <input
                v-model="row.facts.category"
                list="cats"
                placeholder="分类代码"
              /><datalist id="cats">
                <option
                  v-for="c in rows.filter((x) => x.kind === 'categories')"
                  :value="c.code"
                /></datalist
              ><input v-model="row.facts.series" placeholder="系列" /><input
                v-model="row.facts.brand"
                placeholder="品牌"
              /><input
                v-model="row.internal.supplier"
                placeholder="内部供应商"
              /><input v-model="row.internal.cost" placeholder="内部成本" />
            </div>
            <div v-for="(s, i) in row.facts.specs" class="bar">
              <input v-model="s.name" placeholder="参数" /><input
                v-model="s.value"
                placeholder="值"
              /><input v-model="s.unit" placeholder="单位" /><button
                @click="row.facts.specs.splice(i, 1)"
              >
                移除
              </button>
            </div>
            <button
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
            </button>
            <button
              @click="row.facts.specs.push({ name: '', value: '', unit: '' })"
            >
              + 参数</button
            ><button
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
            </button>
            <p>关联内容</p>
            <el-select multiple filterable v-model="row.facts.related"
              ><el-option v-for="x in rows" :value="x.code" :label="x.code"
            /></el-select>
            <p>公开资料 · JPG / PNG / PDF</p>
            <input type="file" @change="upload" /><button
              v-for="(a, i) in row.facts.assets"
              @click="row.facts.assets.splice(i, 1)"
            >
              移除 {{ a }}
            </button>
          </details>
          <section class="panel">
            <div class="bar">
              <button
                v-for="l in languages"
                :disabled="!row.id && l !== 'en'"
                :class="{ primary: lang === l }"
                @click="selectLang(l)"
              >
                {{ l }}
              </button>
            </div>
            <p>{{ page?.state }} {{ page?.path }}</p>
            <details v-if="page">
              <summary @click="versions">最近 50 个版本</summary>
              <p v-for="v in history" :key="v.id">
                {{ v.time }} · {{ v.actor }} · {{ v.action }}
                <button @click="draft = clone(v.snapshot)">载入编辑器</button>
              </p>
            </details>
            <div v-for="(label, k) in labels">
              <label
                >{{ label }}
                <input type="checkbox" :value="k" v-model="draft.locked" /> AI
                锁定</label
              >
              <p v-if="lang !== 'en'" class="muted">
                {{ row.pages.find((v: any) => v.lang === "en")?.draft[k] }}
              </p>
              <textarea
                v-if="k === 'body' || k === 'summary'"
                :rows="k === 'body' ? 8 : 2"
                v-model="draft[k]"
              /><input v-else class="wide" v-model="draft[k]" />
            </div>
            <label
              ><input type="checkbox" v-model="draft.index" />允许索引</label
            >
            <div class="bar">
              <button @click="save">保存草稿</button
              ><button v-if="page?.state === 'DRAFT'" @click="action('submit')">
                提交审核</button
              ><template
                v-if="
                  page?.state === 'REVIEW' &&
                  (admin || user.role === 'REVIEWER')
                "
                ><button class="primary" @click="action('publish')">
                  批准并发布</button
                ><button @click="action('reject')">退回</button></template
              ><button v-if="page?.path" @click="action('unpublish')">
                下架
              </button>
            </div>
          </section></template
        >
      </section>
      <section v-if="tab === tabs[1]">
        <div class="panel">
          {{ totals }}
          <p />
          渠道询盘数 {{ channel }} <button @click="dump">导出 JSON</button>
        </div>
        <div class="panel" v-for="x in rows">
          <b
            >{{ x.payload.company }} · {{ x.payload.name }} ·
            {{ x.payload.country }}</b
          >
          <p>{{ x.id }} · {{ x.payload.email }} · {{ x.created }}</p>
          <p v-for="l in x.payload.lines">{{ l.model }} × {{ l.qty }}</p>
          <p>{{ x.payload.message }}</p>
          <div v-if="embedded && x.status !== 'SPAM'" class="bar">
            <button class="primary" @click="transfer(x,'customer')">转入客户跟进</button>
            <button @click="transfer(x,'quote')">带入报价</button>
          </div>
          <small
            >{{ x.payload.source }} · {{ x.payload.utm }} · 邮件
            {{ x.mail }}</small
          >
          <button
            v-if="x.payload.attachment"
            @click="
              call('admin/files/' + x.payload.attachment).then((b) =>
                download(b, x.id),
              )
            "
          >
            下载附件
          </button>
          <p v-for="n in x.notes">{{ n.time }} {{ n.actor }} · {{ n.body }}</p>
          <div class="bar">
            <select v-model="x.status">
              <option
                v-for="s in [
                  'NEW',
                  'CONTACTED',
                  'QUALIFIED',
                  'QUOTED',
                  'NEGOTIATING',
                  'WON',
                  'LOST',
                  'SPAM',
                ]"
              >
                {{ s }}
              </option></select
            ><input v-model="x.owner" placeholder="负责人" /><input
              v-model="x.note"
              placeholder="跟进备注"
            /><button
              @click="
                call('admin/inquiries/' + x.id, {
                  owner: x.owner || '',
                  status: x.status,
                  note: x.note || '',
                }).then(() => load(tab))
              "
            >
              保存跟进
            </button>
          </div>
        </div>
      </section>
      <section v-if="tab === tabs[2] && ai" class="panel">
        <h3>模型与凭据</h3>
        <div v-for="m in ai.models" class="bar">
          <input v-model="m.name" placeholder="别名" /><select
            v-model="m.provider"
          >
            <option>OpenAI</option>
            <option>Gemini</option>
            <option>DeepSeek</option></select
          ><input v-model="m.model" placeholder="模型 ID" /><input
            type="password"
            placeholder="留空保留原密钥"
            v-model="m.key"
          /><label
            >每百万 Token 估价<input
              type="number"
              v-model.number="m.rate" /></label
          ><label><input type="checkbox" v-model="m.enabled" />启用</label
          ><button @click="testModel(m.name)">测试已保存模型</button>
        </div>
        <button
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
        </button>
        <h3>任务路由</h3>
        <div v-for="k in tasks" class="bar">
          <b>{{ k }}</b
          ><input
            v-model="ai.routes[k].primary"
            placeholder="主模型别名"
          /><input v-model="ai.routes[k].backup" placeholder="备用别名" /><input
            v-model="ai.routes[k].prompt"
            placeholder="生成要求"
          />
        </div>
        <label>术语表<textarea v-model="ai.glossary" /></label
        ><label
          >24 小时预算<input type="number" v-model.number="ai.budget" /></label
        ><button
          class="primary"
          @click="call('admin/ai', ai).then(() => load(tab))"
        >
          保存配置
        </button>
        <p v-for="j in jobs">
          {{ j.created }} · {{ j.input.task }} · {{ j.input.lang }} ·
          {{ j.state }} {{ j.result }}
          <button
            v-if="j.state === 'FAILED'"
            @click="call('admin/ai/retry/' + j.id, {}).then(() => load(tab))"
          >
            重试
          </button>
        </p>
      </section>
      <div v-if="tab === tabs[3]" class="panel">
        <p>启用语言代码，使用英文逗号分隔。英语始终启用。</p>
        <input class="wide" v-model="setting" /><button
          @click="
            call(
              'admin/languages',
              setting.split(',').map((s) => s.trim()),
            ).then(() => load(tab))
          "
        >
          保存语言
        </button>
      </div>
      <div v-if="tab === tabs[4]" class="panel">
        <p v-for="u in rows">
          {{ u.email }} · {{ u.role }} · {{ u.active ? "启用" : "停用" }}
        </p>
        <form
          class="bar"
          v-if="user.role === 'SUPER_ADMIN'"
          @submit.prevent="
            call('admin/users', account).then(() => {
              account.password = '';
              load(tab);
            })
          "
        >
          <input
            required
            type="email"
            v-model="account.email"
            placeholder="邮箱"
          /><input
            required
            minlength="12"
            type="password"
            v-model="account.password"
            placeholder="新密码，至少12位"
          /><select v-model="account.role">
            <option v-for="r in roles">{{ r }}</option></select
          ><label><input type="checkbox" v-model="account.active" />启用</label
          ><button>创建 / 重置并更新</button>
        </form>
      </div>
      <div class="panel" v-if="tab === tabs[5]">
        <details v-for="x in rows">
          <summary>
            {{ x.time }} · {{ x.actor }} · {{ x.action }} · {{ x.target }}
          </summary>
          {{ x.snapshot }}
        </details>
      </div>
    </main>
  </div>
</template>
