<script setup>
import { onMounted, ref } from 'vue';
import { signIn } from '../stores/session.js';
import { toast } from '../utils/dialog.js';
import BrandLogo from '../components/common/BrandLogo.vue';

const props = defineProps({
  defaultPassword: { type: Boolean, default: false },
  expired: { type: Boolean, default: false },
});

const username = ref('admin');
const password = ref('');
const busy = ref(false);
const err = ref('');
const pwdRef = ref(null);

async function submit() {
  if (busy.value) return;
  err.value = '';
  const u = username.value.trim();
  if (!u || !password.value) { err.value = '请填写账号和密码'; return; }
  busy.value = true;
  try {
    await signIn(u, password.value);
    toast('登录成功', 'ok');
    // 登录状态变化由 useBootstrap 监听 auth.token 驱动加载，这里不再发事件
  } catch (e) {
    err.value = e.message || '登录失败';
    password.value = '';
    pwdRef.value?.focus?.();
  } finally { busy.value = false; }
}

onMounted(() => { pwdRef.value?.focus?.(); });
</script>

<template>
  <div class="login-page">
    <div class="login-card">
      <div class="login-hd">
        <BrandLogo variant="wide" :height="30" />
        <div>
          <h1>SOHO 外贸工作台</h1>
          <p>客户 · PI 收汇 · 报价 · 多渠道会话</p>
        </div>
      </div>

      <div class="login-form">
        <label class="fl">账号</label>
        <el-input v-model="username" placeholder="账号" size="large" autocomplete="username" @keyup.enter="submit" />
        <label class="fl">密码</label>
        <el-input
          ref="pwdRef" v-model="password" type="password" show-password size="large"
          placeholder="密码" autocomplete="current-password" @keyup.enter="submit"
        />
        <div v-if="err" class="login-err">{{ err }}</div>
        <el-button type="primary" class="login-btn" size="large" :loading="busy" @click="submit">登录</el-button>
      </div>

      <div v-if="expired && !err" class="login-tip warn">登录已失效，请重新登录</div>
      <div v-else-if="props.defaultPassword" class="login-tip">
        初始账号 <code>admin</code> / 密码 <code>admin</code>，登录后可在「设置 → 登录与安全」里改。
      </div>

      <div class="login-foot">数据只存在本机 data/db.json，不上传任何服务器</div>
    </div>
  </div>
</template>
