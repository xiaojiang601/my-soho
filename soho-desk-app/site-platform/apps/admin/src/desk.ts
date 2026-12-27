// Only transfer a user-selected business snapshot. Never share session or cost fields.
const parentOrigin = document.referrer && new URL(document.referrer).origin;
export const embedded = window.parent !== window &&
  /^http:\/\/(127\.0\.0\.1|localhost):(5173|5273|15273)$/.test(parentOrigin);
function send(type: string, data: object) {
  if (embedded) window.parent.postMessage({ type, ...data }, parentOrigin);
}
export function ready() { send('huanyu.ready', {}); }
export function transfer(x: any, action: string) {
  if (action === 'product') {
    const specs = x.facts.specs.map((s:any) => s.name+' '+s.value+s.unit).join(', ');
    send('huanyu.quote', {items:[{d:[x.code,x.facts.series,specs].filter(Boolean).join(' · '),q:1}]});
    return;
  }
  const {company,name,email,country,message,lines} = x.payload;
  const items = lines.map((l:any) => ({d:l.model,q:l.qty}));
  if (action === 'quote') send('huanyu.quote',{items,email});
  else send('huanyu.customer',{id:x.id,company,name,email,country,message,items});
}
