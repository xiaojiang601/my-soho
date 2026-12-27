export default defineEventHandler((e) => {
  setHeader(e, "Content-Type", "text/plain");
  return (
    "User-agent: *\nAllow: /\nSitemap: " +
    useRuntimeConfig().public.site +
    "/sitemap.xml\n"
  );
});
