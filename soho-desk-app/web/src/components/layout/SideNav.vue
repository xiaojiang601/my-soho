<script setup>
import { Folder, Document, DataAnalysis, Files, FolderOpened, List, Search, ArrowRight, Box, ChatDotRound, MagicStick, Collection, User, Tickets, Monitor } from '@element-plus/icons-vue';
const icons = {'site-categories':Folder,'site-content':Document,'site-workbench':DataAnalysis,'site-types':Files,'site-series':FolderOpened,'site-attributes':List,'site-search':DataAnalysis,'site-seo':Search,site:Box,'site-inquiries':ChatDotRound,'site-ai':MagicStick,'site-languages':Collection,'site-account':User,'site-logs':Tickets};
/**
 * 左侧导航栏：品牌、菜单、实时推送状态、折叠按钮。
 * 折叠状态与 ⌘/Ctrl+B 快捷键由 useSidebar 自己管理，外部只负责布局。
 */
import {computed,ref,watch} from 'vue';
import { routes } from '../../router/routes.js';
import { route, navigate } from '../../router/nav.js';
import { store, loadInbox } from '../../stores/app.js';
import { auth } from '../../stores/auth.js';
import { useSidebar } from '../../composables/useSidebar.js';
import BrandLogo from '../common/BrandLogo.vue';

const { narrow, sideCollapsed, toggle } = useSidebar({ enabled: () => !!auth.token });

const group = routes.find(r=>r.children);
const inSite = computed(()=>group?.children.some(p=>p.name===route.name));
const expanded = ref(!!inSite.value);
watch(()=>route.name,()=>{expanded.value=!!inSite.value});
function toggleSite(){
  if(sideCollapsed.value){ toggle(); expanded.value=true; }
  else expanded.value=!expanded.value;
}
const unread = computed(() => store.inbox.reduce((s, c) => s + (c.unread || 0), 0));
// 'unread' → 未回复会话数；'todo' → 待办中心未读项（含 bad/warn）
const badgeOf = (r) => {
  if (r.badge === 'unread') return unread.value;
  if (r.badge === 'todo') return store.todoCounts?.total || 0;
  return 0;
};
const todoBad = computed(() => store.todoCounts?.bad || 0);

// 存储信息来自 settings.storage（store.info()），后端未就绪时回退到 SQLite 文案
const storageText = computed(() => {
  const s = store.settings?.storage;
  if (!s) return '本地 SQLite 存储';
  const kb = s.size ? Math.max(1, Math.round(s.size / 1024)) : 0;
  return `SQLite · ${kb ? kb + ' KB' : '空库'} · r${s.revision || 0}`;
});

function go(name) {
  navigate(name);
  if (name === 'inbox') loadInbox().catch(() => {});
}
</script>

<template>
  <aside class="side" :class="{ collapsed: sideCollapsed }">
    <div class="brand">
      <BrandLogo variant="mark" :height="26" />
      <div class="brand-txt">
        <div class="nm">SOHO 外贸工作台</div>
        <div class="sb">Trade Pilot Desk v2</div>
      </div>
    </div>

    <nav class="nav">
      <template v-for="r in routes" :key="r.name">
      <button
        class="nav-item" :class="{ active: r.children ? inSite && (!expanded || sideCollapsed) : route.name === r.name }"
        :title="sideCollapsed ? r.label : ''"
        :aria-expanded="r.children ? expanded && !sideCollapsed : undefined"
        :aria-label="r.label"
        @click="r.children ? toggleSite() : go(r.name)"
      >
        <el-icon v-if="r.children" class="ic"><Monitor/></el-icon><span v-else class="ic">{{ r.icon }}</span>
        <span class="lbl">{{ r.label }}</span>
        <el-icon v-if="r.children && !sideCollapsed" class="arrow" :class="{rotated:expanded}"><ArrowRight/></el-icon>
        <span
          v-if="badgeOf(r)" class="pill-count"
          :class="{ 'is-warn': r.badge === 'todo' && !todoBad }"
        >{{ badgeOf(r) }}</span>
      </button>
      <el-menu v-if="r.children && expanded && !sideCollapsed && !narrow" class="subnav"
        :default-active="route.name" @select="go" aria-label="独立站">
        <el-menu-item v-for="child in r.children" :key="child.name" :index="child.name"
          :aria-current="route.name===child.name?'page':undefined">
          <el-icon><component :is="icons[child.name]"/></el-icon>{{child.label}}
        </el-menu-item>
      </el-menu>
      </template>
    </nav>
    <nav v-if="group && narrow && expanded" class="nav mobile-sub" aria-label="独立站">
      <button v-for="child in group.children" :key="child.name" class="nav-item" :aria-current="route.name===child.name?'page':undefined" :class="{active:route.name===child.name}" @click="go(child.name)">{{child.label}}</button>
    </nav>

    <div class="foot">
      <div class="dot-line" style="margin-bottom:6px">
        <i class="dot" :class="store.sseConnected ? 'd-ok' : 'd-off'"></i>
        {{ store.sseConnected ? '实时推送已连接' : '实时推送未连接' }}
      </div>
      {{ storageText }}
    </div>

    <div class="side-bottom">
      <button
        class="collapse-btn" type="button"
        :title="sideCollapsed ? '展开菜单（⌘B）' : '收起菜单（⌘B）'"
        @click="toggle"
      >
        <span class="cb-ic">{{ sideCollapsed ? '›' : '‹' }}</span>
        <span v-if="!sideCollapsed" class="cb-txt">收起菜单</span>
      </button>
    </div>
  </aside>
</template>

<style scoped>
.arrow{margin-left:auto;color:var(--mut);font-size:13px;transition:transform .16s}
.rotated{transform:rotate(90deg)}
.nav-item[aria-expanded=true]{font-weight:600;color:var(--pri)}
.subnav.el-menu{border:0;border-left:1px solid var(--bd);margin:0 0 6px 21px;padding-left:9px;display:grid;gap:3px;background:transparent}
.subnav .el-menu-item{padding:0 10px;height:34px;line-height:34px;font-size:13px;border-radius:7px;color:#526276}
.subnav .el-menu-item .el-icon{font-size:15px;width:16px;margin-right:9px}
.subnav .el-menu-item:hover{background:#f5f7fa;color:var(--pri)}
.subnav .el-menu-item.is-active,.mobile-sub .nav-item.active{background:#eaf1f7;color:var(--pri);font-weight:600}
.subnav .is-active:before{content:'';position:absolute;left:-11px;top:7px;width:3px;height:20px;border-radius:2px;background:var(--acc)}
.subnav .is-active .el-icon{color:var(--acc)}
.mobile-sub{border-top:1px solid var(--bd2);padding-top:7px;margin-top:6px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr))}
.mobile-sub .nav-item{justify-content:center;padding:8px 2px;font-size:12px}
@media(min-width:861px){.nav{overflow-y:auto;min-height:0;scrollbar-width:thin}}
</style>
