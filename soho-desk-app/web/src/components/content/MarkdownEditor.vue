<script setup>
import {ref,nextTick} from 'vue'
import MarkdownBody from './MarkdownBody.vue'
const props=defineProps({modelValue:String,images:Object})
const emit=defineEmits(['update:modelValue'])
const field=ref(),mode=ref('分栏')
const tools=[
 ['二级标题','## ','','章节标题'],['三级标题','### ','','小节标题'],
 ['加粗','**','**','重点'],['列表','- ','','列表项'],['步骤','1. ','','操作步骤'],
 ['引用','> ','','注意事项'],['链接','[','](https://example.com)','链接文字'],
 ['表格','| 参数 | 数值 | 单位 |\n| --- | --- | --- |\n| ',' |  |  |','参数名']
]
async function insert([label,before,after,hint]){
 const el=field.value.textarea
 const value=props.modelValue||''
 const start=el.selectionStart,end=el.selectionEnd
 const text=value.slice(start,end)||hint
 const block=!['加粗','链接','图片'].includes(label)
 const left=value.slice(0,start),right=value.slice(end)
 const prefix=left+(block&&left&&!left.endsWith('\n')?'\n\n':'')+before
 emit('update:modelValue',prefix+text+after+(block&&right&&!right.startsWith('\n')?'\n\n':'')+right)
 await nextTick()
 el.focus()
 el.setSelectionRange(prefix.length,prefix.length+text.length)
}
</script>
<template>
<div class="writer">
 <div class="md-mode-row">
  <el-radio-group v-model="mode" size="small">
   <el-radio-button v-for="v in ['编辑','分栏','预览']" :key="v" :value="v">{{v}}</el-radio-button>
  </el-radio-group>
  <span>Markdown · {{modelValue?.length||0}} 字符</span>
 </div>
 <div v-show="mode!=='预览'" class="tools">
  <el-button v-for="tool in tools" :key="tool[0]" size="small" text @mousedown.prevent @click="insert(tool)">{{tool[0]}}</el-button>
  <el-dropdown trigger="click" :disabled="!Object.keys(images).length" @command="id=>insert(['图片','![','](asset:'+id+')','图片说明'])">
   <el-button text size="small" :disabled="!Object.keys(images).length">插入已上传图片</el-button>
   <template #dropdown><el-dropdown-menu>
    <el-dropdown-item v-for="(url,id) in images" :key="id" :command="id"><img :src="url" width="72" height="48" style="object-fit:contain" alt="选择图片"></el-dropdown-item>
   </el-dropdown-menu></template>
  </el-dropdown>
 </div>
 <div class="panes" :class="{split:mode==='分栏'}">
  <el-input v-show="mode!=='预览'" ref="field" type="textarea" :model-value="modelValue" @update:model-value="v=>emit('update:modelValue',v)" placeholder="用 ## 开始章节，页面主标题由标题字段生成。" :maxlength="80000" resize="none"/>
  <section v-if="mode!=='编辑'" class="reading">
   <MarkdownBody v-if="modelValue" :body="modelValue" :images="images"/>
   <span v-else>输入正文后在这里查看排版</span>
  </section>
 </div>
</div>
</template>
<style scoped>
.writer{container-type:inline-size;border:1px solid var(--el-border-color);border-radius:7px;overflow:hidden}
.md-mode-row,.tools{display:flex;align-items:center;flex-wrap:wrap;padding:7px 10px;gap:4px;background:#f6f8fb;border-bottom:1px solid var(--el-border-color-lighter)}
.md-mode-row{min-height:42px;justify-content:space-between}.writer span{font-size:12px;color:#66758a}
.tools .el-button{margin:0}
.panes{display:grid;grid-template-columns:minmax(0,1fr)}
.panes.split{grid-template-columns:repeat(2,minmax(0,1fr))}
.panes :deep(textarea),.reading{box-sizing:border-box;height:clamp(320px,48vh,620px);padding:18px;overflow:auto;background:white}
.panes :deep(textarea){font:14px/1.8 ui-monospace,monospace;border-radius:0}
.reading{min-width:0}
@container(max-width:700px){.panes.split{grid-template-columns:minmax(0,1fr)}.split :deep(textarea),.split .reading{height:280px}}
</style>
