import {brandPages} from '../../../utils/brands'
import {mainPaths} from '../../../utils/library'
export default defineEventHandler(async (e) => {
  const c = useRuntimeConfig(),
    site = c.public.site;
  const name = getRouterParam(e, "name");
  const data:any[] = await $fetch(
    c.internalApi + "/public/pages",
  );
  const urls =
    name === "main.xml"
      ? [...brandPages(data).filter(b=>b.index).map(b=>b.path),...mainPaths,...mainPaths.map(p=>'/zh-cn'+p)]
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
