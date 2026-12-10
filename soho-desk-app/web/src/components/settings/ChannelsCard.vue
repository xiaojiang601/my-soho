<script setup>
/** 渠道凭证：WhatsApp Cloud API / Messenger Platform */
import { computed, ref } from 'vue';
import { store, loadState } from '../../stores/app.js';
import { toast } from '../../utils/dialog.js';
import { updateSettings } from '../../api/settings.js';

const s = computed(() => store.state.settings);

const ch = ref({
  wa: { ...s.value.channels.whatsapp, accessToken: '', appSecret: '' },
  fb: { ...s.value.channels.messenger, pageAccessToken: '', appSecret: '' },
  webhookBase: s.value.webhookBase,
});

/** 只提交渠道字段；模板由 TemplatesCard 单独保存，互不覆盖 */
async function saveChannels() {
  const payload = {
    webhookBase: ch.value.webhookBase,
    channels: {
      whatsapp: {
        phoneNumberId: ch.value.wa.phoneNumberId,
        businessAccountId: ch.value.wa.businessAccountId,
        verifyToken: ch.value.wa.verifyToken,
        apiVersion: ch.value.wa.apiVersion,
      },
      messenger: {
        pageId: ch.value.fb.pageId,
        verifyToken: ch.value.fb.verifyToken,
        apiVersion: ch.value.fb.apiVersion,
      },
    },
  };
  if (ch.value.wa.accessToken) payload.channels.whatsapp.accessToken = ch.value.wa.accessToken;
  if (ch.value.wa.appSecret) payload.channels.whatsapp.appSecret = ch.value.wa.appSecret;
  if (ch.value.fb.pageAccessToken) payload.channels.messenger.pageAccessToken = ch.value.fb.pageAccessToken;
  if (ch.value.fb.appSecret) payload.channels.messenger.appSecret = ch.value.fb.appSecret;
  try {
    await updateSettings(payload);
    ch.value.wa.accessToken = ''; ch.value.wa.appSecret = '';
    ch.value.fb.pageAccessToken = ''; ch.value.fb.appSecret = '';
    await loadState();
    toast('渠道配置已保存', 'ok');
  } catch (e) { toast(e.message, 'error'); }
}

function copyWebhook(path) {
  const base = (ch.value.webhookBase || location.origin).replace(/\/$/, '');
  const url = base + path;
  navigator.clipboard.writeText(url).then(
    () => toast('已复制：' + url, 'ok'),
    () => toast('复制失败，请手动复制：' + url, 'error'),
  );
}

const webhookPreview = computed(() => {
  const base = (ch.value.webhookBase || location.origin).replace(/\/$/, '');
  return { wa: base + '/webhooks/whatsapp', fb: base + '/webhooks/messenger' };
});
</script>

<template>
  <div class="card">
    <div class="hd"><h3>渠道凭证</h3><span class="hint">WhatsApp Cloud API / Messenger Platform</span></div>
    <div class="bd">
      <div class="note" style="margin-bottom:12px">
        <b>发消息</b>：填好 Token 即可从收件箱直接发。<b>收消息</b>：必须给平台一个公网 HTTPS 地址（Webhook），
        localhost 不行；上线到服务器或用内网穿透（如 Cloudflare Tunnel / ngrok）后把地址填进平台的回调设置。
      </div>

      <div class="f2">
        <div>
          <div class="sec-t">WhatsApp Cloud API</div>
          <div class="field"><label>Phone Number ID</label><el-input v-model="ch.wa.phoneNumberId" placeholder="1234567890" /></div>
          <div class="field"><label>Business Account ID</label><el-input v-model="ch.wa.businessAccountId" placeholder="WABA ID" /></div>
          <div class="field">
            <label>Access Token {{ s.channels.whatsapp.hasToken ? '（已保存，留空不改）' : '' }}</label>
            <el-input v-model="ch.wa.accessToken" type="password" placeholder="EAAG..." />
          </div>
          <div class="field">
            <label>App Secret（校验 Webhook 签名）</label>
            <el-input v-model="ch.wa.appSecret" type="password" :placeholder="s.channels.whatsapp.hasAppSecret ? '已保存，留空不改' : '可选，但强烈建议填'" />
          </div>
          <div class="f2">
            <div class="field"><label>Verify Token</label><el-input v-model="ch.wa.verifyToken" /></div>
            <div class="field"><label>API 版本</label><el-input v-model="ch.wa.apiVersion" /></div>
          </div>
          <div class="tiny">回调地址：<code>{{ webhookPreview.wa }}</code>
            <el-button size="small" style="margin-left:6px" @click="copyWebhook('/webhooks/whatsapp')">复制</el-button>
          </div>
        </div>

        <div>
          <div class="sec-t">Facebook Messenger</div>
          <div class="field"><label>Page ID</label><el-input v-model="ch.fb.pageId" placeholder="1043..." /></div>
          <div class="field">
            <label>Page Access Token {{ s.channels.messenger.hasToken ? '（已保存，留空不改）' : '' }}</label>
            <el-input v-model="ch.fb.pageAccessToken" type="password" placeholder="EAAG..." />
          </div>
          <div class="field">
            <label>App Secret（校验 Webhook 签名）</label>
            <el-input v-model="ch.fb.appSecret" type="password" :placeholder="s.channels.messenger.hasAppSecret ? '已保存，留空不改' : '可选，但强烈建议填'" />
          </div>
          <div class="f2">
            <div class="field"><label>Verify Token</label><el-input v-model="ch.fb.verifyToken" /></div>
            <div class="field"><label>API 版本</label><el-input v-model="ch.fb.apiVersion" /></div>
          </div>
          <div class="tiny">回调地址：<code>{{ webhookPreview.fb }}</code>
            <el-button size="small" style="margin-left:6px" @click="copyWebhook('/webhooks/messenger')">复制</el-button>
          </div>
        </div>
      </div>

      <div class="field" style="margin-top:12px">
        <label>公网基础地址（用于拼出上面的回调地址）</label>
        <el-input v-model="ch.webhookBase" placeholder="https://your-domain.com" />
      </div>
      <el-button type="primary" @click="saveChannels">保存渠道配置</el-button>
    </div>
  </div>
</template>
