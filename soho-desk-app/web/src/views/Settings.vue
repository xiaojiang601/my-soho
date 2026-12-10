<script setup>
/**
 * 设置页：只负责版式编排，各项配置逻辑在 components/settings/ 下的卡片里。
 * 每张卡自己读写 settings 的对应片段，服务端按字段合并，互不覆盖。
 */
import MembersCard from '../components/settings/MembersCard.vue';
import SellerCard from '../components/settings/SellerCard.vue';
import SecurityCard from '../components/settings/SecurityCard.vue';
import TranslateCard from '../components/settings/TranslateCard.vue';
import ChannelsCard from '../components/settings/ChannelsCard.vue';
import TemplatesCard from '../components/settings/TemplatesCard.vue';
import CadenceCard from '../components/settings/CadenceCard.vue';
import StorageCard from '../components/settings/StorageCard.vue';
import BackupCard from '../components/settings/BackupCard.vue';
</script>

<template>
  <div class="wrap">
    <div class="grid g2e" style="margin-bottom:12px">
      <MembersCard />
      <SellerCard />
    </div>

    <div style="margin-bottom:12px"><SecurityCard /></div>
    <div style="margin-bottom:12px"><TranslateCard /></div>
    <div style="margin-bottom:12px"><ChannelsCard /></div>
    <div style="margin-bottom:12px"><TemplatesCard /></div>
    <div class="grid g2e" style="margin-bottom:12px">
      <CadenceCard />
      <StorageCard />
    </div>
    <BackupCard />
  </div>
</template>
