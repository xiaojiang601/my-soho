<script setup>
/**
 * 应用外壳：只负责三件事 —— 启动状态分支、登录页、主布局。
 * 具体内容交给路由表 + 各页面组件，侧栏/顶栏/提示条各自独立。
 */
import { computed } from 'vue';
import zhCn from 'element-plus/es/locale/lang/zh-cn';
import { route } from './router/nav.js';
import { routeByName } from './router/routes.js';
import { store } from './stores/app.js';
import { auth } from './stores/auth.js';
import { useBootstrap } from './composables/useBootstrap.js';
import SideNav from './components/layout/SideNav.vue';
import TopBar from './components/layout/TopBar.vue';
import Login from './views/Login.vue';

const { booting, bootError, retry } = useBootstrap();

const current = computed(() => routeByName[route.name]?.component || routeByName.dash.component);
</script>

<template>
  <el-config-provider :locale="zhCn" :z-index="2000">
    <div v-if="booting" class="loading">正在连接服务端…</div>

    <Login
      v-else-if="!auth.token"
      :default-password="auth.defaultPassword"
      :expired="auth.expired"
    />

    <div v-else-if="bootError" class="loading" style="flex-direction:column;gap:10px">
      <div>{{ bootError }}</div>
      <el-button @click="retry">重试</el-button>
    </div>

    <div v-else-if="!store.ready" class="loading">正在加载数据…</div>

    <div v-else class="app">
      <SideNav />
      <main class="main">
        <TopBar />
        <component :is="current" :key="route.name" />
      </main>
    </div>
  </el-config-provider>
</template>
