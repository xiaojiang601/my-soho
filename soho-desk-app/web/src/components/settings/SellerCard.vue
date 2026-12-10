<script setup>
/**
 * 卖方信息：PI / 报价单 PDF 抬头与银行信息，以及公司 logo。
 *
 * logo 不走 db.json —— 图片落到 data/brand/logo.<ext>，这里只负责把本地文件读成
 * data URL 传给服务端；换完 loadState() 让 settings.brand.logoVersion 变化，
 * 全站 <BrandLogo> 自动换新图。
 */
import { computed, ref } from 'vue';
import { store, loadState } from '../../stores/app.js';
import { toast } from '../../utils/dialog.js';
import { updateSettings } from '../../api/settings.js';
import { brandLogoUrl, uploadBrandLogo, resetBrandLogo } from '../../api/brand.js';

const seller = ref({ ...(store.state.settings.seller || {}) });
const logoCustom = computed(() => !!store.state.settings.brand?.logoCustom);
const logoSrc = computed(() => brandLogoUrl(store.state.settings.brand?.logoVersion || ''));
const fileRef = ref(null);
const uploading = ref(false);

async function saveSeller() {
  try { await updateSettings({ seller: seller.value }); await loadState(); toast('公司信息已保存', 'ok'); }
  catch (e) { toast(e.message, 'error'); }
}

/** 图片读成 data URL；超过最长边 1200px 或文件偏大时先缩一次，别把几十兆塞进请求 */
function readImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('读取文件失败'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      // SVG 是矢量，缩放没意义也不该经过 canvas
      if (file.type === 'image/svg+xml') return resolve(dataUrl);
      const img = new Image();
      img.onerror = () => reject(new Error('这个文件不是有效的图片'));
      img.onload = () => {
        const max = 1200;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        if (scale === 1 && file.size <= 600 * 1024) return resolve(dataUrl);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        // JPG 没有透明通道，先铺白底，避免透明区域变黑
        if (file.type !== 'image/png') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL(file.type === 'image/png' ? 'image/png' : 'image/jpeg', 0.92));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

async function onFile(e) {
  const file = e.target.files?.[0];
  e.target.value = ''; // 允许连续选同一个文件
  if (!file) return;
  uploading.value = true;
  try {
    const dataUrl = await readImage(file);
    await uploadBrandLogo(dataUrl);
    await loadState();
    toast('logo 已更新，PI 与报价单会一起换', 'ok');
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    uploading.value = false;
  }
}

async function resetLogo() {
  uploading.value = true;
  try {
    await resetBrandLogo();
    await loadState();
    toast('已还原为内置 logo', 'ok');
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    uploading.value = false;
  }
}
</script>

<template>
  <div class="card">
    <div class="hd"><h3>公司信息（用于 PI / 报价单抬头）</h3><span class="hint">卖方抬头、银行信息与公司 logo</span></div>
    <div class="bd">
      <div class="logo-row">
        <div class="logo-box"><img :src="logoSrc" alt="公司 logo" /></div>
        <div class="logo-act">
          <div class="tiny">这个 logo 会出现在左侧导航、登录页，以及 PI / 报价单的 PDF 里（预览与导出同一份）。建议横版、透明底 PNG，高度 ≥ 80px。</div>
          <div class="logo-btns">
            <el-button size="small" :loading="uploading" @click="fileRef?.click()">上传替换</el-button>
            <el-button v-if="logoCustom" size="small" text :loading="uploading" @click="resetLogo">还原内置</el-button>
            <span class="tiny">{{ logoCustom ? '当前：自定义' : '当前：内置' }}</span>
          </div>
        </div>
      </div>
      <input ref="fileRef" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden @change="onFile" />

      <div class="field"><label>公司名称</label><el-input v-model="seller.name" placeholder="Ningbo XX Machinery Co., Ltd." /></div>
      <div class="field"><label>地址</label><el-input v-model="seller.address" placeholder="No.1 Road, Yinzhou, Ningbo, Zhejiang, China" /></div>
      <div class="f2">
        <div class="field"><label>电话</label><el-input v-model="seller.tel" placeholder="+86 574 8888 8888" /></div>
        <div class="field"><label>邮箱</label><el-input v-model="seller.email" placeholder="sales@example.com" /></div>
      </div>
      <div class="field"><label>银行信息</label><el-input v-model="seller.bank" placeholder="Bank of China, Ningbo Branch / A/C 1234 5678 9012 / SWIFT BKCHCNBJ950" /></div>
      <el-button type="primary" @click="saveSeller">保存公司信息</el-button>
    </div>
  </div>
</template>

<style scoped>
.logo-row{display:flex;gap:14px;align-items:center;margin-bottom:14px}
.logo-box{
  flex:0 0 168px;height:64px;display:grid;place-items:center;padding:6px 10px;
  border:1px solid var(--bd2);border-radius:9px;
  /* 棋盘格底，透明 PNG 也能看清边界 */
  background:
    linear-gradient(45deg,#f2f4f7 25%,transparent 25%,transparent 75%,#f2f4f7 75%) 0 0/12px 12px,
    linear-gradient(45deg,#f2f4f7 25%,transparent 25%,transparent 75%,#f2f4f7 75%) 6px 6px/12px 12px,
    #fff;
}
.logo-box img{max-width:100%;max-height:100%;object-fit:contain}
.logo-act{min-width:0;flex:1}
.logo-btns{display:flex;align-items:center;gap:8px;margin-top:8px}
@media (max-width:720px){
  .logo-row{flex-direction:column;align-items:stretch}
  .logo-box{flex:0 0 auto}
}
</style>
