<script setup>
import {computed} from 'vue'
import {renderBody} from 'huanyu-markdown'
import 'huanyu-markdown/body.css'
const props=defineProps({body:String,images:Object})
const html=computed(()=>renderBody(props.body,props.images))
</script>
<template><div class="huanyu-body" @click.capture.prevent v-html="html"/></template>
