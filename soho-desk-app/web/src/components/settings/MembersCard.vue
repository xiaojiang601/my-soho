<script setup>
/** 成员与操作人：只是归属标记，不是登录账号 */
import { computed, ref } from 'vue';
import { store, loadState } from '../../stores/app.js';
import { toast } from '../../utils/dialog.js';
import { updateSettings } from '../../api/settings.js';

const s = computed(() => store.state.settings);
const newOwner = ref('');

async function addOwner() {
  const n = newOwner.value.trim();
  if (!n) return toast('请输入名字', 'error');
  if (store.state.owners.includes(n)) return toast('该成员已存在', 'error');
  try {
    await updateSettings({ owners: [...store.state.owners, n] });
    newOwner.value = '';
    await loadState();
    toast('已添加 ' + n, 'ok');
  } catch (e) { toast(e.message, 'error'); }
}

async function removeOwner(n) {
  if (store.state.owners.length <= 1) return toast('至少保留一位成员', 'error');
  try {
    await updateSettings({ owners: store.state.owners.filter((o) => o !== n), owner: store.state.owner === n ? undefined : store.state.owner });
    await loadState();
    if (store.state.owner === n) { await updateSettings({ owner: store.state.owners[0] }); await loadState(); }
    toast('已移除 ' + n, 'ok');
  } catch (e) { toast(e.message, 'error'); }
}
</script>

<template>
  <div class="card">
    <div class="hd"><h3>成员与操作人</h3><span class="hint">归属标记，不是登录</span></div>
    <div class="bd">
      <div class="field">
        <label>当前操作人</label>
        <el-select :model-value="store.state.owner" @change="(v) => updateSettings({ owner: v }).then(loadState)">
          <el-option v-for="o in store.state.owners" :key="o" :label="o" :value="o" />
        </el-select>
      </div>
      <div class="field">
        <label>新增成员</label>
        <div style="display:flex;gap:8px">
          <el-input v-model="newOwner" placeholder="例如 同事 B" @keydown.enter="addOwner" />
          <el-button @click="addOwner">添加</el-button>
        </div>
      </div>
      <div class="field">
        <label>已有成员</label>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <span v-for="o in store.state.owners" :key="o" class="pill">
            {{ o }}
            <button v-if="store.state.owners.length > 1" class="x" style="font-size:14px;padding:0 2px" @click="removeOwner(o)">×</button>
          </span>
        </div>
      </div>
      <div class="note">
        数据存在<b>服务端</b>（data/db.json），同一台机器上多人、多浏览器打开看到的是同一份台账。
        操作人只是归属标记，真正进系统要先过登录（账号 {{ s.auth.username }}）。
      </div>
    </div>
  </div>
</template>
