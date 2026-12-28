<script setup lang="ts">
import {computed,ref,watch,nextTick,onMounted} from 'vue'
const {page,rows,zh,prefix,t}=defineProps<{page:any,rows:any[],zh:boolean,prefix:string,t:string[]}>()
import {renderBody} from 'huanyu-markdown'
import 'huanyu-markdown/body.css'
const isContent=['articles','solutions','pages'].includes(page.kind)
const bodyHtml=computed(()=>renderBody(page.body,Object.fromEntries(images.value.map(id=>[id,api+'/public/files/'+id]))))
const api='/gateway'
const related=rows.filter(x=>x.path!==page.path&&page.facts.related.includes(x.code))
const images=computed<string[]>(()=>Array.isArray(page.facts?.assets)?page.facts.assets:[])
const current=ref(0)
const strip=ref<HTMLElement|null>(null)
const assetTypes=ref<Record<string,string>>({})
const probed=new Set<string>()
const curId=computed(()=>images.value[current.value]||'')
const curType=computed(()=>assetTypes.value[curId.value]||'')
const curIsVideo=computed(()=>curType.value.startsWith('video/'))
const isVideo=(id:string)=>(assetTypes.value[id]||'').startsWith('video/')
const started=ref(false)
const player=ref<HTMLVideoElement|null>(null)
watch(()=>page.path,()=>{current.value=0})
watch(images,(ids)=>{probe(ids||[])}, {deep:true})
onMounted(()=>probe(images.value))
async function probe(ids:string[]){
  for(const id of ids||[]){
    if(!id||probed.has(id))continue
    probed.add(id)
    try{
      const r=await fetch(api+'/public/files/'+id,{method:'HEAD'})
      const ty=(r.headers.get('content-type')||'').split(';')[0].trim().toLowerCase()
      if(ty)assetTypes.value={...assetTypes.value,[id]:ty}
      else probed.delete(id)
    }catch{probed.delete(id)}
  }
}
watch(current,()=>{
  zoomed.value=false
  started.value=false
  nextTick(centerThumb)
})
watch(curIsVideo,(v)=>{if(v)zoomed.value=false})
function centerThumb(){
  const c=strip.value
  const el=c?.querySelector<HTMLElement>('.thumb.active')
  if(!c||!el)return
  const cr=c.getBoundingClientRect(),er=el.getBoundingClientRect()
  const left=c.scrollLeft+(er.left-cr.left)-(c.clientWidth-er.width)/2
  c.scrollTo({left:Math.max(0,left),behavior:'smooth'})
}
function playVideo(){
  const v=player.value
  if(!v)return
  v.muted=false
  started.value=true
  v.play().catch(()=>{})
}
function meta(e:Event){
  const v=e.target as HTMLVideoElement
  if(!started.value&&v.currentTime===0){try{v.currentTime=0.05}catch{}}
}
function hideImg(e:Event){
  const img=e.target as HTMLElement
  img.hidden=true
}
function go(step:number){
  const n=images.value.length
  if(n<2)return
  current.value=(current.value+step+n)%n
}
const ZOOM=2.4
const stage=ref<HTMLElement|null>(null)
const zoomed=ref(false)
const natural=ref({w:0,h:0})
const point=ref({x:.5,y:.5})
const lens=ref({left:0,top:0,size:0})
function loaded(e:Event){
  const img=e.target as HTMLImageElement
  natural.value={w:img.naturalWidth||1,h:img.naturalHeight||1}
}
function track(e:MouseEvent){
  if(curIsVideo.value)return
  const el=stage.value
  if(!el)return
  const r=el.getBoundingClientRect()
  const iw=natural.value.w||1,ih=natural.value.h||1
  const boxAspect=r.width/r.height,imgAspect=iw/ih
  let dw=r.width,dh=r.height
  if(imgAspect>boxAspect)dh=r.width/imgAspect
  else dw=r.height*imgAspect
  const dx=(r.width-dw)/2,dy=(r.height-dh)/2
  const cx=(e.clientX-r.left-dx)/dw
  const cy=(e.clientY-r.top-dy)/dh
  if(cx<0||cx>1||cy<0||cy>1){zoomed.value=false;return}
  point.value={x:cx,y:cy}
  lens.value={left:dx+cx*dw,top:dy+cy*dh,size:Math.min(dw,dh)*.42}
  zoomed.value=true
}
function leave(){zoomed.value=false}
</script>
<template>
<article class="detail" :class="{'reading-page':isContent}">
 <div>
 <p v-if="!isContent" class="kicker">{{page.facts.brand}} {{page.facts.series}} · {{page.code}}</p>
 <p class="intro">{{page.summary}}</p>
 <table v-if="page.facts.specs.length"><caption>{{zh?'技术参数':'Technical specifications'}}</caption>
 <tbody><tr v-for="s in page.facts.specs"><th scope="row">{{s.name}}</th><td>{{s.value}} {{s.unit}}</td></tr></tbody></table>
 <div v-if="isContent" class="huanyu-body" v-html="bodyHtml"/>
 <p v-else class="prose-copy">{{page.body}}</p>
 <div class="byline"><time :datetime="page.published">{{page.published?.slice(0,10)}}</time> · {{page.author||'Huanyu Global'}}
 <p v-if="page.source">{{zh?'资料来源':'Source'}} · <a v-if="/^https?:\/\//i.test(page.source)" :href="page.source">{{page.source}}</a><span v-else>{{page.source}}</span></p></div>
 <div v-if="related.length"><h2>{{zh?'相关内容':'Related pages'}}</h2><a v-for="p in related" class="rule" :href="p.path">{{p.title}} →</a></div>
 </div>
 <aside>
 <div v-if="images.length" class="gallery">
  <div ref="stage" class="stage" :class="{video:curIsVideo,playing:started}" @mousemove="track" @mouseleave="leave">
   <template v-if="curIsVideo">
    <video ref="player" class="main-video" :src="api+'/public/files/'+curId" :controls="started" playsinline preload="metadata" :muted="!started" @loadedmetadata="meta" @click="!started && playVideo()"></video>
    <button v-if="!started" type="button" class="play-btn" :aria-label="zh?'播放视频':'Play video'" @click.stop="playVideo">
     <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>
    </button>
   </template>
   <template v-else>
    <img :key="images[current]" class="main" :src="api+'/public/files/'+images[current]" :alt="(page.alt||page.title)+(images.length>1?' '+(current+1):'')" @load="loaded" @error="hideImg">
    <span v-if="zoomed" class="lens" :style="{left:lens.left+'px',top:lens.top+'px',width:lens.size+'px',height:lens.size+'px'}"></span>
   </template>
  </div>
  <div v-if="zoomed && !curIsVideo" class="zoom-pane" aria-hidden="true">
   <img :src="api+'/public/files/'+images[current]" :style="{transform:`translate(${(0.5-point.x)*100}%, ${(0.5-point.y)*100}%) scale(${ZOOM})`,transformOrigin:`${point.x*100}% ${point.y*100}%`}" alt="">
  </div>
  <div v-if="images.length>1" class="controls">
   <button type="button" class="nav prev" :aria-label="zh?'上一张':'Previous'" @click="go(-1)">
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>
   </button>
   <div ref="strip" class="thumbs">
    <button type="button" v-for="(a,i) in images" :key="a" class="thumb" :class="{active:i===current,video:isVideo(a)}" :aria-label="(zh?'查看第':'View item ')+(i+1)" :aria-current="i===current" @click="current=i">
     <span v-if="isVideo(a)" class="thumb-video" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg></span>
     <img v-else loading="lazy" :src="api+'/public/files/'+a" alt="" @error="hideImg">
    </button>
   </div>
   <button type="button" class="nav next" :aria-label="zh?'下一张':'Next'" @click="go(1)">
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>
   </button>
  </div>
 </div>
 <h3>{{isContent?(zh?'需要配套建议？':'Need help selecting a part?'):(zh?'确认选型':'Check compatibility')}}</h3>
 <p>{{zh?'附上铭牌、需求数量和设备型号，方便核对。':'Include your nameplate, quantity and machine model for review.'}}</p>
 <a class="cta" :href="prefix+'/request-a-quote/'+(page.kind==='products'?'?model='+encodeURIComponent(page.code):'')">{{t[2]}} ↗</a>
 <a class="more-link" :href="prefix+'/products/'">{{zh?'浏览产品目录':'Browse the catalog'}} →</a>
 </aside>
</article>
</template>
<style scoped>
.gallery{position:relative;margin-bottom:20px}
.stage{position:relative;overflow:hidden;border:1px solid var(--line);border-radius:3px;background:#f1f5f9;aspect-ratio:4/3;display:flex;align-items:center;justify-content:center;cursor:zoom-in}
.stage.video{background:#0b1622;cursor:default}
.stage.video:not(.playing){cursor:pointer}
.stage .main{width:100%;height:100%;object-fit:contain;display:block;pointer-events:none}
.stage .main[hidden]{display:none}
.stage .main-video{width:100%;height:100%;object-fit:contain;display:block;background:#0b1622}
.play-btn{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:56px;height:56px;padding:0;border-radius:50%;border:0;background:#ffffffe6;color:var(--blue,#0b5fa5);display:grid;place-items:center;cursor:pointer;box-shadow:0 6px 20px #00000059,0 0 0 6px #ffffff26;transition:transform .18s,background .18s,color .18s}
.play-btn:hover{transform:translate(-50%,-50%) scale(1.07);background:var(--blue,#0b5fa5);color:#fff}
.play-btn svg{margin-left:3px}
.lens{position:absolute;transform:translate(-50%,-50%);border:1px solid #fff;background:#ffffff59;box-shadow:0 0 0 1px #061d3026,0 2px 10px #061d3033;border-radius:2px;pointer-events:none}
.zoom-pane{position:absolute;right:calc(100% + 16px);top:0;width:min(420px,38vw);aspect-ratio:4/3;background:#fff;border:1px solid var(--line);border-radius:6px;box-shadow:0 14px 36px #061d3033;overflow:hidden;pointer-events:none;z-index:6}
.zoom-pane img{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:contain;display:block;transition:transform .06s linear}
.controls{display:flex;align-items:center;gap:8px;margin-top:10px}
.nav{flex:0 0 34px;width:34px;height:34px;border:1px solid var(--line);border-radius:50%;background:#fff;color:var(--navy);display:grid;place-items:center;cursor:pointer;padding:0;transition:background .18s,color .18s,border-color .18s}
.nav:hover{background:var(--blue);border-color:var(--blue);color:#fff}
.thumbs{flex:1;min-width:0;display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;-ms-overflow-style:none}
.thumbs::-webkit-scrollbar{display:none}
.thumb{flex:0 0 64px;width:64px;height:48px;padding:0;border:2px solid transparent;border-radius:3px;overflow:hidden;background:#f1f5f9;cursor:pointer;opacity:.72;transition:opacity .18s,border-color .18s;position:relative}
.thumb img{width:100%;height:100%;object-fit:cover;display:block}
.thumb img[hidden]{display:none}
.thumb-video{display:grid;place-items:center;width:100%;height:100%;background:#0b1622;color:#e9f1fa}
.thumb:hover{opacity:1}
.thumb.active{border-color:var(--blue);opacity:1}
@media(max-width:1024px){
 .zoom-pane{display:none}
 .lens{display:none}
}
</style>
