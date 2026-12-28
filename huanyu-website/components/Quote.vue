<script setup lang="ts">
const props = defineProps<{ lang: string; copy: string[] }>();
const api = '/gateway';
const models = [useRoute().query.model || ''].flat().slice(0,30)
const form = reactive({
  name: "",
  email: "",
  company: "",
  country: "",
  message: "",
  lines: models.map(model=>({model:String(model||""),qty:1})),
});
const file = ref<File>(),
  busy = ref(false),
  receipt = ref(""),
  error = ref(false);
let key = "",
  attachment: string | undefined;
function attribution() {
  try {
    if (sessionStorage.hgp) return JSON.parse(sessionStorage.hgp);
  } catch {}
  return {
    source: location.pathname,
    referrer: "",
    utm: { source: "", medium: "", campaign: "" },
  };
}
async function submit() {
  if (busy.value) return;
  busy.value = true;
  error.value = false;
  try {
    if(file.value && file.value.size>5242880) throw Error()
    key ||= crypto.randomUUID();
    if (file.value && !attachment) {
      const fd = new FormData();
      fd.append("file", file.value);
      attachment = (
        await $fetch(api + "/public/files", { method: "POST", body: fd }) as {id:string}).id;
    }
    receipt.value = (
      await $fetch(api + "/public/inquiries", {
        method: "POST",
        body: {
          ...form,
          ...attribution(),
          searchId:lastSearchId(),
          lang: props.lang,
          key,
          attachment,
        },
      }) as {reference:string}).reference;
    const w = window as any;
    (w.dataLayer ||= []).push({ event: "rfq_saved", reference: receipt.value });
  } catch {
    error.value = true;
  } finally {
    busy.value = false;
  }
}
const zh=props.lang.startsWith('zh')
const fields = ["name", "email", "company", "country"] as const;
</script>
<template>
  <section class="rfq-layout">
  <article class="quote">
    <p v-if="receipt" role="status">{{ copy[12] }} · {{ receipt }}</p>
    <form v-else class="grid gap-4" @submit.prevent="submit">
      <h2>{{zh?'联系信息':'Contact details'}}</h2>
      <label class="contact-input" v-for="(k, i) in fields" :key="k"
        >{{ copy[i + 4] }}{{ k==='company'?(zh?'（选填）':' (optional)'):'' }}
        <input
          v-model="form[k]"
          :type="k === 'email' ? 'email' : 'text'"
          maxlength="200"
          :required="k !== 'company'"
      /></label>
      <h2>{{zh?'型号与数量':'Models & quantities'}}</h2>
      <div
        v-for="(line, i) in form.lines"
        :key="i"
        class="flex gap-2 items-end"
      >
        <label>{{ copy[8] }}<input v-model="line.model" maxlength="200" required /></label
        ><label class="w-24"
          >{{ copy[9]
          }}<input
            type="number"
            min="1"
            v-model.number="line.qty"
            required /></label
        ><button v-if="i" type="button" @click="form.lines.splice(i, 1)">
          −
        </button>
      </div>
      <button
        type="button"
        v-if="form.lines.length < 30"
        @click="form.lines.push({ model: '', qty: 1 })"
      >
        + {{ copy[8] }}
      </button>
      <label
        >{{ copy[10] }}<textarea v-model="form.message" maxlength="4000" />
      </label>
      <label
        >PDF / PNG / JPEG ≤ 5 MB<input
          type="file"
          accept=".pdf,.png,.jpg,.jpeg"
          @change="
            file = ($event.target as HTMLInputElement).files?.[0];
            attachment = undefined;
          "
      /></label>
      <p v-if="error" role="alert">{{ copy[13] }}</p>
      <button class="cta" :disabled="busy">{{ busy ? "…" : copy[11] }}</button>
    </form>
  </article>
  <div class="rfq-notes">
   <img src="/images/3.jpg" alt="">
   <div>
    <h2>{{zh?'询价前请准备':'What to include'}}</h2>
    <ul>
     <li>{{zh?'完整型号及后缀，或铭牌照片。':'The full model code and suffix, or a nameplate photo.'}}</li>
     <li>{{zh?'每个型号的数量和交货国家。':'Quantity per model and destination country.'}}</li>
     <li>{{zh?'如需替换，附上接口、安装尺寸或图纸。':'For replacements, include port and mounting details or a drawing.'}}</li>
    </ul>
    <a :href="(lang==='en'?'':'/'+lang)+'/products/'">{{zh?'查询产品型号':'Find a model'}} →</a>
   </div>
  </div>
  </section>
</template>
