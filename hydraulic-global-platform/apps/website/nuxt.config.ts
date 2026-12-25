export default defineNuxtConfig({
  compatibilityDate: "2025-01-01",
  modules: ["@nuxtjs/tailwindcss"],
  css: ["~/assets/css/main.css"],
  runtimeConfig: {
    internalApi: "",
    public: {
      verification:"",whatsapp:"",
      api: "http://localhost:4000/api/v1",
      site: "http://localhost:3000",
    },
  },
  app: { head: { titleTemplate: "%s | Hydraulic Global" } },
});
