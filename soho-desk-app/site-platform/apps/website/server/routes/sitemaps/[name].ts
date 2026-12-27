export default defineEventHandler(async (e) => {
  const c = useRuntimeConfig(),
    site = c.public.site;
  const name = getRouterParam(e, "name");
  const data = await $fetch<any[]>(
    (c.internalApi || c.public.api) + "/public/pages",
  );
  const urls =
    name === "main.xml"
      ? ["/", "/products/", "/resources/", "/oem-solutions/", "/about-us/"]
      : data
          .filter((p) => p.index && name === p.kind + "-" + p.lang + ".xml")
          .map((p) => p.path);
  if (!urls.length) throw createError({ statusCode: 404 });
  setHeader(e, "Content-Type", "application/xml");
  return (
    '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    urls
      .map((path) => "<url><loc>" + site + encodeURI(path) + "</loc></url>")
      .join("") +
    "</urlset>"
  );
});
