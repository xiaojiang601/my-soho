<script setup lang="ts">
useSeoMeta({
  title: "Hydraulic Pumps & OEM Supply Solutions",
  description:
    "Explore hydraulic gear pumps, vane pumps, piston pumps and hydraulic power units with coordinated OEM supply solutions.",
});
const categories = [
  {
    title: "Hydraulic Gear Pumps",
    desc: "Reliable gear pump options for mobile and industrial hydraulic systems.",
    href: "/products/?category=hydraulic-gear-pumps",
  },
  {
    title: "Hydraulic Vane Pumps",
    desc: "Vane pump sourcing for consistent flow and industrial applications.",
    href: "/products/?category=hydraulic-vane-pumps",
  },
  {
    title: "Hydraulic Piston Pumps",
    desc: "Axial piston pump options for demanding hydraulic applications.",
    href: "/products/?category=hydraulic-piston-pumps",
  },
  {
    title: "Hydraulic Power Units",
    desc: "Configured hydraulic power unit sourcing and OEM coordination.",
    href: "/products/?category=hydraulic-power-units",
  },
];
</script>
<template>
  <main>
    <section class="bg-[#102b3f] py-24 text-white md:py-32">
      <div class="container-wide">
        <p
          class="mb-5 text-xs font-semibold uppercase tracking-[.28em] text-cyan-300"
        >
          Hydraulic components · Global supply
        </p>
        <h1 class="max-w-4xl text-4xl font-semibold leading-tight md:text-6xl">
          Hydraulic solutions built around your application.
        </h1>
        <p class="mt-7 max-w-2xl text-lg leading-8 text-slate-300">
          Source hydraulic pumps and power units through a coordinated network
          of manufacturing partners, with OEM support and responsive technical
          communication.
        </p>
        <div class="mt-10 flex flex-wrap gap-4">
          <NuxtLink
            to="/products"
            class="rounded bg-white px-6 py-4 font-semibold text-[#102b3f]"
            >Explore Products</NuxtLink
          >
          <NuxtLink
            to="/request-a-quote"
            class="rounded border border-white/40 px-6 py-4 font-semibold"
            >Discuss Your Requirement</NuxtLink
          >
        </div>
      </div>
    </section>
    <section class="container-wide py-20">
      <div class="mb-10 flex items-end justify-between gap-6">
        <div>
          <p
            class="text-sm font-semibold uppercase tracking-widest text-cyan-700"
          >
            Product portfolio
          </p>
          <h2 class="mt-3 text-3xl font-semibold">Hydraulic products</h2>
        </div>
        <NuxtLink to="/products" class="text-sm font-semibold text-cyan-800"
          >View all products →</NuxtLink
        >
      </div>
      <div class="grid gap-5 md:grid-cols-2">
        <NuxtLink
          v-for="item in categories"
          :key="item.href"
          :to="item.href"
          class="rounded-xl border border-slate-200 bg-white p-8 transition hover:-translate-y-1 hover:shadow-lg"
        >
          <div class="mb-8 h-1 w-12 bg-cyan-700"></div>
          <h3 class="text-xl font-semibold">{{ item.title }}</h3>
          <p class="mt-3 leading-7 text-slate-600">{{ item.desc }}</p>
          <span class="mt-8 inline-block text-sm font-semibold text-cyan-800"
            >Explore range →</span
          >
        </NuxtLink>
      </div>
    </section>
    <section class="bg-[#eaf0f4] py-20">
      <div class="container-wide grid gap-10 md:grid-cols-2 md:items-center">
        <div>
          <p
            class="text-sm font-semibold uppercase tracking-widest text-cyan-800"
          >
            OEM & sourcing
          </p>
          <h2 class="mt-3 text-3xl font-semibold">
            One coordinated point of contact for multiple supply needs.
          </h2>
        </div>
        <div class="leading-8 text-slate-700">
          We coordinate with manufacturing partners across product categories to
          support model matching, OEM requirements and consolidated sourcing.
          Product specifications and manufacturing arrangements are confirmed
          for each inquiry.
        </div>
      </div>
    </section>
  </main>
</template>
