<script setup lang="ts">
const cfg = useRuntimeConfig().public;
function hex(raw: unknown, fallback: string) {
  const value = typeof raw === 'number' ? String(raw).padStart(6, '0') : String(raw)
  return /^#?[a-f0-9]{6}$/i.test(value) ? '#' + value.replace('#', '') : fallback
}
const primary = hex(cfg.themePrimary, '#114e86')
const dark = hex(cfg.themeDark, '#08264c')
const accent = hex(cfg.themeAccent, '#d9a328')
useHead({
  htmlAttrs: {style: '--blue:'+primary+';--navy:'+dark+';--gold:'+accent},
  meta: [{name:'theme-color',content:primary}]
})
const phone = cfg.whatsapp.replace(/\D/g, "");
if (cfg.verification)
  useHead({
    meta: [{ name: "google-site-verification", content: cfg.verification }],
  });
function track() {
  const w = window as any;
  (w.dataLayer ||= []).push({ event: "whatsapp_click" });
}
onMounted(() => {
  try {
    const q = new URLSearchParams(location.search);
    if (!sessionStorage.hgp || q.has("utm_source")) {
      const url = new URL(location.href);
      url.hash = "";
      for (const name of [...url.searchParams.keys()])
        if (
          ![
            "model",
            "category",
            "utm_source",
            "utm_medium",
            "utm_campaign",
          ].includes(name)
        )
          url.searchParams.delete(name);
      sessionStorage.hgp = JSON.stringify({
        source: url.href.slice(0, 1500),
        referrer: document.referrer.split("?")[0]?.slice(0, 1500) || "",
        utm: Object.fromEntries(
          ["source", "medium", "campaign"].map((k) => [
            k,
            (q.get("utm_" + k) || "").slice(0, 200),
          ]),
        ),
      });
    }
  } catch {}
});
</script>
<template>
  <NuxtPage :page-key="(r) => r.fullPath" /><a
    v-if="phone"
    class="fixed right-4 bottom-4 cta"
    @click="track"
    rel="noopener noreferrer"
    target="_blank"
    :href="'https://wa.me/' + phone"
    >WhatsApp ↗</a
  >
</template>
