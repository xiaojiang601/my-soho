<script setup lang="ts">
const props = defineProps<{ lang: string; copy: string[] }>();
const api = useRuntimeConfig().public.api;
const form = reactive({
  name: "",
  email: "",
  company: "",
  country: "",
  message: "",
  lines: [{ model: String(useRoute().query.model || ""), qty: 1 }],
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
    key ||= crypto.randomUUID();
    if (file.value && !attachment) {
      const fd = new FormData();
      fd.append("file", file.value);
      attachment = (
        await $fetch<any>(api + "/public/files", { method: "POST", body: fd })
      ).id;
    }
    receipt.value = (
      await $fetch<any>(api + "/public/inquiries", {
        method: "POST",
        body: {
          ...form,
          ...attribution(),
          lang: props.lang,
          key,
          attachment,
        },
      })
    ).reference;
    const w = window as any;
    (w.dataLayer ||= []).push({ event: "rfq_saved", reference: receipt.value });
  } catch {
    error.value = true;
  } finally {
    busy.value = false;
  }
}
const fields = ["name", "email", "company", "country"] as const;
</script>
<template>
  <article class="container-wide py-14 max-w-2xl">
    <h1>{{ copy[2] }}</h1>
    <p v-if="receipt" role="status">{{ copy[12] }} · {{ receipt }}</p>
    <form v-else class="bg-white grid gap-4 p-6 mt-6" @submit.prevent="submit">
      <label v-for="(k, i) in fields" :key="k"
        >{{ copy[i + 4] }}
        <input
          v-model="form[k]"
          :type="k === 'email' ? 'email' : 'text'"
          maxlength="200"
          :required="k !== 'company'"
      /></label>
      <div
        v-for="(line, i) in form.lines"
        :key="i"
        class="flex gap-2 items-end"
      >
        <label>{{ copy[8] }}<input v-model="line.model" required /></label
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
</template>
