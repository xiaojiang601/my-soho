import {
  db,
  allow,
  Guard,
  entry,
  content,
  locale,
  langs,
  slug,
  found,
  check,
  transaction,
  saveDraft,
  log,
} from "./core";
import {
  Controller,
  Get,
  Post,
  Param,
  Query,
  UseGuards,
  Body,
  Req,
} from "@nestjs/common";
import { z } from "zod";
@Controller("public")
export class Catalogue {
  @Get("pages") async list() {
    const enabled = await langs();
    const pages = await db.page.findMany({
      where: {
        path: { not: null },
        lang: { in: enabled },
        entry: { archived: false },
      },
      select: {
        live: true,
        path: true,
        lang: true,
        entryId: true,
        published: true,
        entry: { select: { kind: true, code: true } },
      },
      orderBy: { published: "desc" },
    });
    return pages.map(({ live, entry, ...p }) => ({
      ...p,
      ...entry,
      ...(live as any),
    }));
  }
  @Get("resolve") async resolve(@Query("path") path: string) {
    const route = found(
      await db.route.findUnique({
        where: { path },
        include: { page: { include: { entry: true } } },
      }),
    );
    const p = route.page;
    return found(
      !p.entry.archived && p.path && (await langs()).includes(p.lang)
        ? { path: p.path }
        : null,
    );
  }
}
@Controller("admin")
@UseGuards(Guard)
export class Editor {
  @Get("templates") async templates(@Req() r:any) {
    allow(r,"PRODUCT_MANAGER");
    return (await db.setting.findUnique({where:{key:"productTemplates"}}))?.value ||
      {revision:0,attributes:[],types:[],series:[]};
  }
  @Post("templates") async updateTemplates(@Req() r:any,@Body() body:unknown) {
    allow(r,"PRODUCT_MANAGER");
    const name=z.string().trim().min(1).max(120);
    const data=z.object({
      revision:z.number().int().nonnegative(),
      attributes:z.array(z.object({name,unit:z.string().max(80),filter:z.boolean(),compare:z.boolean()})),
      types:z.array(z.object({name,category:z.string().max(400).optional(),fields:z.array(name)})),
      series:z.array(z.object({name,type:name,defaults:z.record(z.string(),z.string().max(400))}))
    }).parse(body);
    for(const group of [data.attributes,data.types,data.series]){
      check(new Set(group.map(x=>x.name.toLowerCase())).size===group.length,"名称重复");
      check(group.every(x=>!Object.prototype.hasOwnProperty.call(Object.prototype,x.name) && x.name!=="prototype"),"名称不可用");
    }
    for(const t of data.types) check(t.fields.every(f=>data.attributes.some(a=>a.name===f)),"引用的属性不存在");
    for(const s of data.series){
      const type=data.types.find(t=>t.name===s.type);
      check(type && Object.keys(s.defaults).every(k=>type.fields.includes(k)),"系列模板不匹配");
    }
    return transaction(async t=>{
      const categories=await t.entry.findMany({where:{kind:'categories',archived:false},select:{code:true}});
      for(const type of data.types) check(!type.category || categories.some((c:any)=>c.code===type.category),'请选择有效产品分类');
      const key="productTemplates";
      const old=await t.setting.findUnique({where:{key}});
      check((old?.value.revision||0)===data.revision,"模板已更新，请刷新后再试");
      data.revision++;
      await t.setting.upsert({where:{key},create:{key,value:data},update:{value:data}});
      await log(t,r.user.email,"templates",key,{revision:data.revision});
      return data;
    });
  }

  @Get("languages") languages() {
    return langs();
  }
  @Post("languages") async configure(@Req() r: any, @Body() b: any) {
    allow(r);
    const value = [...new Set(["en", ...z.array(locale).parse(b)])];
    return db.setting.upsert({
      where: { key: "languages" },
      create: { key: "languages", value },
      update: { value },
    });
  }
  @Get("entries") async list(@Req() r: any) {
    allow(r, "PRODUCT_MANAGER", "CONTENT_EDITOR", "TRANSLATOR", "REVIEWER");
    const rows = await db.entry.findMany({
      include: { pages: true },
      orderBy: { code: "asc" },
    });
    return rows.map(({ internal, ...row }) => ({
      ...row,
      internal: ["ADMIN", "SUPER_ADMIN", "PRODUCT_MANAGER"].includes(
        r.user.role,
      )
        ? internal
        : { supplier: "", cost: "" },
    }));
  }
  @Post("entries") async save(@Req() r: any, @Body() b: any) {
    const { revision, ...data } = entry.parse(b);
    allow(
      r,
      ...(data.kind === "products" || data.kind === "categories"
        ? ["PRODUCT_MANAGER"]
        : ["CONTENT_EDITOR"]),
    );
    return transaction(async (t) => {
      if(data.kind==='categories'){
        const cats=await t.entry.findMany({where:{kind:'categories',archived:false}});
        const parents=new Map<string,string>(cats.map((c:any)=>[c.code,c.facts.category]));
        const seen=new Set([data.code]);
        let parent=data.facts.category;
        while(parent){
          check(!seen.has(parent),'不能选择自己或子分类作为上级');
          check(parents.has(parent),'上级分类不存在或已归档');
          seen.add(parent);
          parent=parents.get(parent)||'';
        }
      }
      if(data.kind==='products' && data.facts.productType){
        const cfg=(await t.setting.findUnique({where:{key:'productTemplates'}}))?.value;
        const type=cfg?.types.find((x:any)=>x.name===data.facts.productType);
        check(type && (!type.category||type.category===data.facts.category),'产品类型与分类不匹配');
        check(!data.facts.series||cfg.series.some((x:any)=>x.name===data.facts.series&&x.type===type.name),'系列与类型不匹配');
      }
      if (b.id) {
        const previous = found<any>(
          await t.entry.findUnique({ where: { id: b.id } }),
        );
        check(
          previous.kind === data.kind &&
            previous.code === data.code &&
            revision === previous.revision,
          "Code locked or stale revision",
        );
        await t.page.updateMany({
          where: { entryId: b.id },
          data: { state: "DRAFT", rev: { increment: 1 } },
        });
      }
      const row = b.id
        ? await t.entry.update({
            where: { id: b.id },
            data: { ...data, revision: { increment: 1 } },
          })
        : await t.entry.create({ data });
      await log(t, r.user.email, "entry", row.id, data);
      return { id: row.id };
    });
  }
  @Get("history/:id") async history(@Req() r: any, @Param("id") id: string) {
    allow(r, "PRODUCT_MANAGER", "CONTENT_EDITOR", "TRANSLATOR", "REVIEWER");
    found(await db.page.findUnique({ where: { id } }));
    return db.log.findMany({
      where: { target: id, action: { in: ["draft", "publish"] } },
      orderBy: { time: "desc" },
      take: 50,
    });
  }
  @Post("archive/:id") async archive(@Req() r: any, @Param("id") id: string) {
    allow(r);
    return transaction(async (t) => {
      const item=await t.entry.findUnique({where:{id}});
      if(item?.kind==='categories'){
        const refs=await t.entry.count({where:{archived:false,facts:{path:['category'],equals:item.code}}});
        const cfg=(await t.setting.findUnique({where:{key:'productTemplates'}}))?.value;
        check(!refs&&!cfg?.types.some((x:any)=>x.category===item.code),'分类仍被引用，请先调整子分类、产品或类型');
      }
      await t.page.updateMany({
        where: { entryId: id },
        data: { path: null, state: "DRAFT", rev: { increment: 1 } },
      });
      await t.entry.update({ where: { id }, data: { archived: true } });
      return log(t, r.user.email, "archive", id);
    });
  }
  @Post("draft/:id/:lang") async draft(
    @Req() r: any,
    @Param("id") id: string,
    @Param("lang") lang: string,
    @Body() b: any,
  ) {
    allow(
      r,
      ...(lang === "en"
        ? ["CONTENT_EDITOR", "PRODUCT_MANAGER"]
        : ["TRANSLATOR", "CONTENT_EDITOR"]),
    );
    check((await langs()).includes(lang));
    return transaction(async (t) => {
      const row = found<any>(await t.entry.findUnique({ where: { id } }));
      check(!row.archived && row.revision === b.revision, "Reload entry");
      return saveDraft(
        t,
        id,
        lang,
        content.parse(b.draft),
        b.rev,
        r.user.email,
      );
    });
  }
  @Post("workflow/:id/:op") async action(
    @Req() r: any,
    @Param("id") id: string,
    @Param("op") op: string,
    @Body() b: any,
  ) {
    allow(
      r,
      ...(op === "submit"
        ? ["CONTENT_EDITOR", "TRANSLATOR", "PRODUCT_MANAGER"]
        : ["REVIEWER"]),
    );
    return transaction(async (t) => {
      const p = found<any>(
        await t.page.findUnique({ where: { id }, include: { entry: true } }),
      );
      check(p.rev === b.rev && !p.entry.archived, "Stale version");
      const data: any = { rev: { increment: 1 } };
      if (op === "submit") {
        check(p.state === "DRAFT");
        data.state = "REVIEW";
      } else if (op === "reject") {
        check(p.state === "REVIEW");
        data.state = "DRAFT";
      } else if (op === "unpublish") {
        data.path = null;
        data.state = "DRAFT";
      } else {
        check(op === "publish" && p.state === "REVIEW", "Review required");
        const e = p.entry,
          d = p.draft;
        if (p.lang !== "en") {
          const en = await t.page.findFirst({
            where: { entryId: e.id, lang: "en" },
          });
          check(
            en?.rev === p.sourceRev && en.state === "LIVE",
            "English updated. Verify and save translation again.",
          );
        }
        const part = slug(d.slug || (e.kind === "products" ? e.code : d.title));
        check(
          (e.kind !== "products" || part.includes(slug(e.code))) &&
            part &&
            part.length <= 160 &&
            d.summary.trim() &&
            d.body.trim(),
          "Check slug, summary and body",
        );
        if (e.kind === "products")
          check(d.title.toUpperCase().includes(e.code.toUpperCase()), "标题需包含型号 "+e.code+"，请保存草稿后重新提交审核");
        const path =
          (p.lang === "en" ? "" : "/" + p.lang) +
          "/" +
          e.kind +
          "/" +
          part +
          "/";
        const prior = await t.route.findUnique({ where: { path } });
        check(!prior || prior.pageId === id, "URL already reserved");
        if (!prior) await t.route.create({ data: { path, pageId: id } });
        Object.assign(data, {
          path,
          live: { ...d, facts: e.facts },
          published: new Date(),
          state: "LIVE",
          reviewer: r.user.email,
        });
      }
      const result = await t.page.update({ where: { id }, data });
      await log(t, r.user.email, op, id, result.draft);
      return result;
    });
  }
}
