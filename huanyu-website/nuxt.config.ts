export default defineNuxtConfig({
  compatibilityDate:'2025-01-01', ssr:true, devtools:{enabled:false},
  modules:['@nuxtjs/tailwindcss'], css:['~/assets/css/main.css','~/assets/css/market.css'],
  runtimeConfig:{internalApi:'http://127.0.0.1:14008/api/v1',public:{
    site:'http://127.0.0.1:13008', whatsapp:'', verification:'', themePrimary:'114e86', themeDark:'08264c', themeAccent:'d9a328'
  }},
  app:{head:{titleTemplate:'%s | Huanyu Global',link:[{rel:'icon',href:'/images/logo.png'}]}},
  routeRules:{'/images/**':{headers:{'cache-control':'public,max-age=86400'}}}
})
