<script setup lang="ts">
const words: Record<string, string[]> = {
  en: "Products|Resources|Request a quote|Search models or specifications|Name|Email|Company|Country|Model|Qty|Requirements|Send inquiry|Received|Unable to submit. Check fields and retry.|All categories|No published models match.|OEM & supply|Downloads".split(
    "|",
  ),
  vi: "Sản phẩm|Tài liệu|Yêu cầu báo giá|Tìm mã hoặc thông số|Họ tên|Email|Công ty|Quốc gia|Mã máy|Số lượng|Yêu cầu|Gửi yêu cầu|Đã nhận|Kiểm tra và thử lại|Tất cả|Không có kết quả|Dịch vụ OEM|Tải xuống".split(
    "|",
  ),
  id: "Produk|Panduan|Minta penawaran|Cari model|Nama|Email|Perusahaan|Negara|Model|Jumlah|Pesan|Kirim|Diterima|Periksa dan coba lagi|Semua|Tidak ada hasil|Layanan OEM|Unduhan".split(
    "|",
  ),
  th: "ผลิตภัณฑ์|คู่มือ|ขอใบเสนอราคา|ค้นหารุ่น|ชื่อ|อีเมล|บริษัท|ประเทศ|รุ่น|จำนวน|ข้อความ|ส่ง|ได้รับแล้ว|กรุณาลองใหม่|ทั้งหมด|ไม่พบข้อมูล|บริการ OEM|ดาวน์โหลด".split(
    "|",
  ),
  ms: "Produk|Panduan|Minta sebut harga|Cari model|Nama|E-mel|Syarikat|Negara|Model|Kuantiti|Mesej|Hantar|Diterima|Sila cuba lagi|Semua|Tiada hasil|Perkhidmatan OEM|Muat turun".split(
    "|",
  ),
  "zh-cn":
    "产品|技术资源|获取报价|搜索型号或技术参数|姓名|邮箱|公司|国家|型号|数量|采购需求|提交询价|已收到|请检查内容并重试|全部分类|暂无匹配产品|OEM 服务|资料下载".split(
      "|",
    ),
};
const c = useRuntimeConfig(),
  api = c.public.api,
  site = c.public.site,
  base = (import.meta.server && c.internalApi) || api;
const route = useRoute(),
  path = decodeURI(route.path).replace(/\/*$/, "/");
const { data, error } = await useFetch<any[]>(base + "/public/pages", {
  key: "catalogue-" + path,
});
if (error.value) throw createError({ statusCode: 503 });
const all = data.value || [],
  first = path.split("/")[1] || "";
const lang =
  first && first !== "en" && (words[first] || all.some((p) => p.lang === first))
    ? first
    : "en";
const prefix = lang === "en" ? "" : "/" + lang,
  local = path.slice(prefix.length),
  t = words[lang] || words.en!;
const rows = all.filter((p) => p.lang === lang),
  page = rows.find((p) => p.path === path);
const home = local === "/",
  quote = local === "/request-a-quote/",
  products = local === "/products/",
  resources = local === "/resources/";
const generic =
  ["/about-us/", "/oem-solutions/"].includes(local) && lang === "en";
if (!words[lang] && !rows.length) throw createError({ statusCode: 404 });
if (!page && !home && !quote && !products && !resources && !generic) {
  try {
    const r = await $fetch<any>(base + "/public/resolve", { query: { path } });
    await navigateTo(r.path, { redirectCode: 301 });
  } catch (e: any) {
    throw createError({ statusCode: e.statusCode === 404 ? 404 : 503 });
  }
}
const alternates = page ? all.filter((p) => p.entryId === page.entryId) : [];
const q = ref(""),
  cat = ref(
    page?.kind === "categories"
      ? page.code
      : String(route.query.category || ""),
  );
const items = rows.filter((p) =>
  resources
    ? ["articles", "solutions", "pages"].includes(p.kind)
    : p.kind === "products",
);
const filtered = computed(() =>
  items.filter(
    (p) =>
      (!cat.value ||
        p.facts.category.toUpperCase() === cat.value.toUpperCase()) &&
      JSON.stringify([p.title, p.code, p.facts, p.summary])
        .toLowerCase()
        .includes(q.value.toLowerCase()),
  ),
);
const categories = [
  ...new Set(
    [...items.map((p) => p.facts.category), cat.value].filter(Boolean),
  ),
];
const title =
  page?.seoTitle ||
  page?.title ||
  (quote
    ? t[2]
    : resources
      ? t[1]
      : generic
        ? local === "/about-us/"
          ? "About us"
          : t[16]
        : t[0]);
const schema: any[] = [];
if (home)
  schema.push({ "@type": "Organization", name: "Hydraulic Global", url: site });
if (page) {
  schema.push({
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: t[0],
        item: site + prefix + "/",
      },
      { "@type": "ListItem", position: 2, name: page.title, item: site + path },
    ],
  });
  schema.push({
    "@type":
      page.kind === "products"
        ? "Product"
        : page.kind === "articles"
          ? "Article"
          : "WebPage",
    name: page.title,
    headline: page.title,
    description: page.summary,
    sku: page.kind === "products" ? page.code : undefined,
    datePublished: page.published,
  });
}
useHead({
  htmlAttrs: { lang },
  link: [
    { rel: "canonical", href: site + path },
    ...alternates
      .filter((p) => p.index)
      .map((p) => ({
        rel: "alternate",
        hreflang: p.lang,
        href: site + p.path,
      })),
  ],
  script: [
    {
      type: "application/ld+json",
      innerHTML: JSON.stringify({
        "@context": "https://schema.org",
        "@graph": schema,
      }).replaceAll("<", "\\u003c"),
    },
  ],
});
useSeoMeta({
  title,
  description: page?.seoDescription || page?.summary || title,
  ogTitle: title,
  ogUrl: site + path,
  ogDescription: page?.summary || title,
  robots: quote || page?.index === false ? "noindex,follow" : "index,follow",
});
const links = page
  ? alternates
  : [...new Set(["en", ...all.map((p) => p.lang)])].map((l) => ({
      lang: l,
      path: (l === "en" ? "" : "/" + l) + (generic ? "/" : local),
    }));
</script>
<template>
  <header class="bg-[#102b3f] text-white">
    <nav class="container-wide flex flex-wrap gap-5 items-center py-6 text-sm">
      <a class="font-bold tracking-widest mr-auto" :href="prefix + '/'"
        >HYDRAULIC GLOBAL</a
      ><a :href="prefix + '/products/'">{{ t[0] }}</a
      ><a :href="prefix + '/resources/'">{{ t[1] }}</a
      ><a
        v-for="l in links.filter((x) => x.lang !== lang)"
        :key="l.lang"
        :href="l.path"
        >{{ l.lang.toUpperCase() }}</a
      ><a
        class="cta"
        :href="
          prefix +
          '/request-a-quote/' +
          (page?.kind === 'products'
            ? '?model=' + encodeURIComponent(page.code)
            : '')
        "
        >{{ t[2] }} ↗</a
      >
    </nav>
  </header>
  <BrandHome v-if="home && lang === 'en'" />
  <Quote v-if="quote" :copy="t" :lang="lang" />
  <main v-else class="container-wide py-14">
    <section v-if="generic">
      <h1>{{ title }}</h1>
      <p class="my-8">
        We coordinate hydraulic component sourcing with manufacturing partners
        in China. For private labeling, send the model, drawings, quantity and
        packaging requirements for review.
      </p>
    </section>
    <article v-if="page" class="grid gap-10 md:grid-cols-[2fr_1fr]">
      <section>
        <a
          class="text-cyan-800"
          :href="
            prefix + (page.kind === 'products' ? '/products/' : '/resources/')
          "
          >← {{ page.kind === "products" ? t[0] : t[1] }}</a
        >
        <h1 class="mt-7">{{ page.title }}</h1>
        <p class="text-xl text-slate-600 my-6">{{ page.summary }}</p>
        <p class="whitespace-pre-line leading-8">{{ page.body }}</p>
        <table class="my-8 w-full bg-white">
          <tbody>
            <tr v-for="s in page.facts.specs" :key="s.name" class="border-b">
              <th class="p-4 text-left">{{ s.name }}</th>
              <td>{{ s.value }} {{ s.unit }}</td>
            </tr>
          </tbody>
        </table>
        <small
          >{{ page.author }} · {{ page.published.slice(0, 10) }}
          {{ page.source }}</small
        >
        <a
          class="block mt-5 text-cyan-800"
          v-for="p in rows.filter((x) => page.facts.related.includes(x.code))"
          :key="p.path"
          :href="p.path"
          >{{ p.title }} →</a
        >
      </section>
      <aside class="bg-white h-fit p-7 grid gap-5">
        <p>{{ page.facts.brand }} {{ page.facts.series }} · {{ page.code }}</p>
        <a
          v-for="a in page.facts.assets"
          :key="a"
          :href="api + '/public/files/' + a"
          ><img
            loading="lazy"
            :src="api + '/public/files/' + a"
            :alt="page.alt || page.title"
            @error="($event.target as HTMLElement).hidden = true"
          />{{ t[17] }} ↗</a
        >
        <a
          class="cta"
          :href="
            prefix + '/request-a-quote/?model=' + encodeURIComponent(page.code)
          "
          >{{ t[2] }} →</a
        >
      </aside>
    </article>
    <section
      v-if="products || resources || home || page?.kind === 'categories'"
      class="mt-6"
    >
      <component
        :is="(home && lang === 'en') || page ? 'h2' : 'h1'"
        class="text-3xl font-semibold"
        >{{ resources ? t[1] : t[0] }}</component
      >
      <div class="flex flex-wrap gap-3 my-5">
        <a
          v-for="p in rows.filter((x) => x.kind === 'categories')"
          :href="p.path"
          :key="p.path"
          class="text-cyan-800"
          >{{ p.title }} ↗</a
        >
      </div>
      <div class="flex flex-wrap gap-4 my-7">
        <input class="flex-1" :placeholder="t[3]" v-model="q" /><select
          v-if="categories.length"
          v-model="cat"
        >
          <option value="">{{ t[14] }}</option>
          <option v-for="v in categories" :key="v">{{ v }}</option>
        </select>
      </div>
      <div class="grid gap-5 md:grid-cols-3">
        <a
          class="bg-white p-7 border-t-4 border-cyan-700 hover:shadow-lg"
          v-for="p in filtered"
          :key="p.path"
          :href="p.path"
          ><small>{{ p.facts.series }} · {{ p.code }}</small>
          <h2 class="text-xl font-semibold my-4">{{ p.title }} ↗</h2>
          {{ p.summary }}</a
        >
      </div>
      <p v-if="!filtered.length">{{ t[15] }}</p>
    </section>
  </main>
  <footer class="bg-[#102b3f] text-white py-12">
    <div class="container-wide flex gap-6 flex-wrap">
      <a v-if="lang === 'en'" href="/about-us/">About us</a
      ><a v-if="lang === 'en'" href="/oem-solutions/">OEM</a
      ><a
        :href="
          prefix +
          '/request-a-quote/' +
          (page?.kind === 'products'
            ? '?model=' + encodeURIComponent(page.code)
            : '')
        "
        >{{ t[2] }} →</a
      >
    </div>
  </footer>
</template>
