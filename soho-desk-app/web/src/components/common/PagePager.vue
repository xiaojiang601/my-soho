<script setup>
/** 通用分页条：左侧「第 x–y 条 · 每页 n 条」，右侧 Element Plus 分页器 */
import { PAGE_SIZES } from '../../utils/constants.js';

const props = defineProps({
  page: { type: Number, default: 1 },
  pageSize: { type: Number, default: 20 },
  total: { type: Number, default: 0 },
  /** 已格式化的区间文案，例如 "1–20 / 36" */
  range: { type: String, default: '' },
  /** 量词：条 / 张 / 家 */
  unit: { type: String, default: '条' },
});

const emit = defineEmits(['update:page', 'update:pageSize']);
</script>

<template>
  <div v-if="props.total" class="pager">
    <span class="pinfo">第 <b>{{ props.range }}</b> {{ props.unit }} · 每页 {{ props.pageSize }} {{ props.unit }}</span>
    <el-pagination
      :current-page="props.page"
      :page-size="props.pageSize"
      :page-sizes="PAGE_SIZES"
      :total="props.total"
      background
      layout="sizes, prev, pager, next"
      @current-change="(p) => emit('update:page', p)"
      @size-change="(s) => emit('update:pageSize', s)"
    />
  </div>
</template>
