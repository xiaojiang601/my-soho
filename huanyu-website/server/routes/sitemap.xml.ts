export default defineEventHandler(async (e) => {
  const c = useRuntimeConfig(),
    site = c.public.site;
  const data:any[] = await $fetch(
    c.internalApi + "/public/pages",
  );
  const files = [
    "main",
    ...new Set(data.filter((p) => p.index).map((p) => p.kind + "-" + p.lang)),
  ];
  setHeader(e, "Content-Type", "application/xml");
  return (
    '<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    files
      .map(
        (file) =>
          "<sitemap><loc>" +
          site +
          "/sitemaps/" +
          file +
          ".xml</loc></sitemap>",
      )
      .join("") +
    "</sitemapindex>"
  );
});
