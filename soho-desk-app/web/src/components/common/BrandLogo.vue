<script setup>
/**
 * 公司 logo：全站唯一入口，避免各页面自己拼地址。
 * 图片由服务端文件提供（设置里可替换），版本号取 settings.brand.logoVersion，
 * 换图后地址变化 → 浏览器重新拉取，不需要手动清缓存。
 */
import { computed } from 'vue';
import { store } from '../../stores/app.js';
import { brandLogoUrl, brandMarkUrl } from '../../api/brand.js';

const props = defineProps({
  /** wide=横版（用于登录页 / 单据抬头），mark=方形（用于侧栏收起态与图标） */
  variant: { type: String, default: 'wide' },
  height: { type: Number, default: 28 },
});

const version = computed(() => store.state?.settings?.brand?.logoVersion || '');
const src = computed(() => (props.variant === 'mark' ? brandMarkUrl() : brandLogoUrl(version.value)));
</script>

<template>
  <img
    class="brand-logo" :class="variant"
    :src="src" :style="{ height: height + 'px' }"
    :alt="variant === 'mark' ? '公司标记' : '公司 logo'"
  />
</template>

<style scoped>
.brand-logo{display:block;width:auto;object-fit:contain}
</style>
