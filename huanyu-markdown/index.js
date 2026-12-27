import MarkdownIt from 'markdown-it'

// Only uploaded images are rendered. In the desk, use authenticated blob previews.
const md = new MarkdownIt({html:false,breaks:true,linkify:false})
const allowed = md.validateLink
md.validateLink = url => allowed(url) && /^(?:https?:\/\/|mailto:|\/(?!\/)|#|asset:)/i.test(url)
const image = md.renderer.rules.image
md.renderer.rules.image = (tokens,i,options,env,self) => {
  const token=tokens[i]
  const id=/^asset:([a-f0-9-]{36})$/i.exec(token.attrGet('src'))?.[1]
  const src=id && env.assets?.[id]
  if(!src)return md.utils.escapeHtml(token.content||'')
  token.attrSet('src',src)
  token.attrSet('loading','lazy')
  return image(tokens,i,options,env,self)
}
md.renderer.rules.link_open=(tokens,i,options,env,self)=>{
  const token=tokens[i]
  if(token.attrGet('href')?.startsWith('asset:'))token.attrSet('href','#')
  return self.renderToken(tokens,i,options)
}
md.renderer.rules.table_open=()=>'<div class="md-scroll"><table>'
md.renderer.rules.table_close=()=>'</table></div>'
export function renderBody(body='',assets={}){
 const env={assets}
 const tokens=md.parse(body,env)
 for(const t of tokens){
  if(t.tag==='h1')t.tag='h2'
  if(t.type==='ordered_list_open'){
   const number=t.attrGet('start')
   if(number)t.attrSet('start',String(Number(number)))
  }
 }
 return md.renderer.render(tokens,md.options,env)
}
