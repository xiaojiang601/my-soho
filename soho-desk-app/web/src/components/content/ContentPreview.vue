<script setup>
import {ref} from 'vue'
import MarkdownBody from './MarkdownBody.vue'
defineProps({draft:Object,images:Object,lang:String,kind:String,code:String})
const device=ref('桌面')
</script>
<template>
<div class="top">
 <el-radio-group v-model="device" size="small">
  <el-radio-button value="桌面">桌面</el-radio-button>
  <el-radio-button value="手机">手机</el-radio-button>
 </el-radio-group>
 <el-tag :type="draft.index?'success':'info'">{{lang}} · {{draft.index?'允许索引':'禁止索引'}}</el-tag>
</div>
<div class="stage">
 <article :class="{phone:device==='手机'}">
  <div class="banner">{{draft.title||code||'未填写标题'}}</div>
  <div class="copy">
   <p class="lead">{{draft.summary}}</p>
   <MarkdownBody :body="draft.body" :images="images"/>
   <div class="by">{{draft.author||'Huanyu Global'}}<div v-if="draft.source">{{draft.source}}</div></div>
  </div>
 </article>
</div>
<el-divider>搜索摘要示意</el-divider>
<div class="snippet">
 <small>Huanyu Global · {{lang==='en'?'':'/'+lang}}/{{kind}}/{{draft.slug||'自动生成'}}/</small>
 <div>{{draft.seoTitle||draft.title}} | Huanyu Global</div>
 {{draft.seoDescription||draft.summary}}
</div>
</template>
<style scoped>
.top{display:flex;justify-content:space-between;margin-bottom:12px}
.stage{background:#eef2f7;padding:10px;overflow-wrap:anywhere}
article{background:white;margin:auto;max-width:100%}
.phone{width:390px}
.banner{padding:28px 5%;background:linear-gradient(110deg,#041d3a,#185186);color:white;font-size:30px;font-weight:700;line-height:1.25}
.banner:before{content:'';display:block;width:42px;height:3px;background:#e1ac39;margin-bottom:12px}
.phone .banner{font-size:24px}
.copy{padding:20px 5%}
.copy .lead{font-size:18px;color:#506278;margin:0 0 20px}
.by{font-size:13px;color:#506278;margin-top:18px}
.snippet{max-width:600px;line-height:1.6;overflow-wrap:anywhere;color:#465164}
.snippet div{font-size:19px;color:#1a0dab}
</style>
