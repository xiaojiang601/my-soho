<script setup>
/** 登录与安全：修改密码 */
import { computed, ref } from 'vue';
import { store, loadState } from '../../stores/app.js';
import { toast } from '../../utils/dialog.js';
import { changePassword } from '../../api/auth.js';

const s = computed(() => store.state.settings);
const pwd = ref({ old: '', next: '', repeat: '' });
const pwdBusy = ref(false);

async function savePassword() {
  if (!pwd.value.old || !pwd.value.next) return toast('请填写原密码和新密码', 'error');
  if (pwd.value.next.length < 4) return toast('新密码至少 4 位', 'error');
  if (pwd.value.next !== pwd.value.repeat) return toast('两次输入的新密码不一致', 'error');
  pwdBusy.value = true;
  try {
    await changePassword(pwd.value.old, pwd.value.next);
    pwd.value = { old: '', next: '', repeat: '' };
    await loadState();
    toast('密码已更新，下次登录用新密码', 'ok');
  } catch (e) { toast(e.message, 'error'); } finally { pwdBusy.value = false; }
}
</script>

<template>
  <div class="card">
    <div class="hd">
      <h3>登录与安全</h3>
      <span class="hint">账号 {{ s.auth.username }} · 密码以加盐哈希存储</span>
    </div>
    <div class="bd">
      <div class="grid g2e" style="gap:12px;align-items:start">
        <div>
          <div class="field"><label>原密码</label><el-input v-model="pwd.old" type="password" show-password autocomplete="current-password" /></div>
          <div class="field"><label>新密码</label><el-input v-model="pwd.next" type="password" show-password placeholder="至少 4 位" autocomplete="new-password" /></div>
          <div class="field"><label>确认新密码</label><el-input v-model="pwd.repeat" type="password" show-password autocomplete="new-password" @keydown.enter="savePassword" /></div>
          <el-button type="primary" :loading="pwdBusy" @click="savePassword">修改密码</el-button>
        </div>
        <div class="note">
          登录账号是 <b>{{ s.auth.username }}</b>，密码只存盐 + SHA-256 摘要，db.json 里看不到明文。
          <span v-if="s.auth.defaultPassword" style="color:var(--warn)">当前仍是初始密码 admin，建议现在改成自己的。</span>
          <span v-else>上次修改：{{ String(s.auth.updatedAt || '').slice(0, 10) || '—' }}</span>
          <br>改完不影响当前登录，退出后需要重新登录一次。
        </div>
      </div>
    </div>
  </div>
</template>
