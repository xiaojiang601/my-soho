import {
  db,
  env,
  Guard,
  allow,
  digest,
  found,
  check,
  transaction,
  saveDraft,
  content,
  langs,
  locale,
  log,
} from "./core";
import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  UseGuards,
  Req,
} from "@nestjs/common";
import { z } from "zod";
import { createCipheriv, createDecipheriv, randomBytes } from "crypto";
import { Queue, Worker } from "bullmq";
import { createTransport } from "nodemailer";
const secret = Buffer.from(env.KEY_HEX!, "hex");
function seal(key: string) {
  const iv = randomBytes(12),
    c = createCipheriv("aes-256-gcm", secret, iv);
  return Buffer.concat([iv, c.update(key), c.final(), c.getAuthTag()]).toString(
    "base64",
  );
}
function open(value: string) {
  const b = Buffer.from(value, "base64"),
    c = createDecipheriv("aes-256-gcm", secret, b.subarray(0, 12));
  c.setAuthTag(b.subarray(-16));
  return Buffer.concat([c.update(b.subarray(12, -16)), c.final()]).toString();
}
const url = new URL(env.REDIS_URL!);
const connection = {
  host: url.hostname,
  port: +url.port || 6379,
  password: decodeURIComponent(url.password),
};
const queue = new Queue("hgp", { connection });
const providers = {
  OpenAI: "https://api.openai.com/v1",
  Gemini: "https://generativelanguage.googleapis.com/v1beta/openai",
  DeepSeek: "https://api.deepseek.com",
};
const task = z.enum(["translate", "description", "outline", "faq", "seo"]);
const model = z.object({
  name: z.string().min(1),
  provider: z.enum(["OpenAI", "Gemini", "DeepSeek"]),
  model: z.string().min(1),
  key: z.string(),
  enabled: z.boolean(),
  rate: z.number().nonnegative(),
});
const config = z.object({
  models: z.array(model),
  routes: z.record(
    z.object({ primary: z.string(), backup: z.string(), prompt: z.string() }),
  ),
  glossary: z.string(),
  budget: z.number().positive(),
});
async function settings() {
  return (await db.setting.findUnique({ where: { key: "ai" } }))?.value as any;
}
async function request(m: z.infer<typeof model>, prompt: string) {
  const res = await fetch(providers[m.provider] + "/chat/completions", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + open(m.key),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: m.model,
      messages: [{ role: "user", content: prompt }],
      max_tokens: 2000,
    }),
    signal: AbortSignal.timeout(45000),
  });
  if (!res.ok) throw Error("Provider HTTP " + res.status);
  const data: any = await res.json();
  return {
    text: String(data.choices[0].message.content),
    tokens: Number(data.usage?.total_tokens || 0),
  };
}
@Controller("admin/ai")
@UseGuards(Guard)
export class Studio {
  @Get() async read(@Req() r: any) {
    allow(r);
    const cfg = await settings();
    return {
      config: cfg
        ? { ...cfg, models: cfg.models.map((m: any) => ({ ...m, key: "" })) }
        : null,
      jobs: await db.job.findMany({ take: 100, orderBy: { created: "desc" } }),
    };
  }
  @Post() async update(@Req() r: any, @Body() b: any) {
    allow(r);
    const value = config.parse(b),
      old = await settings();
    check(
      new Set(value.models.map((m) => m.name)).size === value.models.length,
    );
    for (const m of value.models)
      m.key = m.key
        ? seal(m.key)
        : found<any>(
            old?.models.find(
              (x: any) => x.name === m.name && x.provider === m.provider,
            ),
          ).key;
    await db.setting.upsert({
      where: { key: "ai" },
      create: { key: "ai", value },
      update: { value },
    });
    return log(db, r.user.email, "configure", "ai");
  }
  @Post("test/:name") async test(@Req() r: any, @Param("name") name: string) {
    allow(r);
    const m = found<any>(
      (await settings())?.models.find((x: any) => x.name === name && x.enabled),
    );
    await request(m, "Reply OK");
    return { ok: true };
  }
  @Post("jobs") async create(@Req() r: any, @Body() b: any) {
    allow(r);
    const data = z.object({ id: z.string(), task, lang: locale }).parse(b);
    check((await langs()).includes(data.lang));
    const e = found(
      await db.entry.findUnique({
        where: { id: data.id },
        include: { pages: true },
      }),
    );
    const en = found(e.pages.find((p) => p.lang === "en")),
      dest = e.pages.find((p) => p.lang === data.lang);
    const input = { ...data, source: en.rev, rev: dest?.rev || 0 };
    const key = digest(JSON.stringify(input));
    const j = await db.job.upsert({
      where: { key },
      create: { input, key },
      update: {},
    });
    if (j.state === "WAITING")
      await queue.add(
        "ai",
        { id: j.id },
        {
          jobId: j.id,
          attempts: 3,
          backoff: { type: "exponential", delay: 2000 },
          removeOnComplete: true,
          removeOnFail: true,
        },
      );
    return j;
  }
  @Post("retry/:id") async retry(@Req() r: any, @Param("id") id: string) {
    allow(r);
    const j = await db.job.update({
      where: { id, state: "FAILED" },
      data: { state: "WAITING" },
    });
    await queue.add(
      "ai",
      { id },
      { jobId: id, removeOnComplete: true, removeOnFail: true },
    );
    return j;
  }
}
export async function execute(id: string, call = request) {
  const job = found(await db.job.findUnique({ where: { id } }));
  if (job.state === "DONE") return;
  const i: any = job.input,
    cfg = await settings(),
    route = cfg?.routes[i.task];
  check(route, "Missing route");
  const e = found(
    await db.entry.findUnique({
      where: { id: i.id },
      include: { pages: true },
    }),
  );
  const en = found(e.pages.find((p) => p.lang === "en")),
    dest = e.pages.find((p) => p.lang === i.lang);
  check(
    !e.archived && en.rev === i.source && (dest?.rev || 0) === i.rev,
    "Stale",
  );
  const d = content.parse(en.draft),
    out = content.parse(dest?.draft || { ...d, slug: "" });
  const fields =
    i.task === "seo"
      ? ["seoTitle", "seoDescription"]
      : i.task === "translate"
        ? ["title", "summary", "body", "seoTitle", "seoDescription", "alt"]
        : ["body"];
  const source = Object.fromEntries(
    fields
      .filter((k: string) => !out.locked.includes(k))
      .map((k: string) => [k, (d as any)[k]]),
  );
  check(Object.keys(source).length);
  const prompt = JSON.stringify({
    instruction:
      "Return JSON only, same keys, preserve model and all technical numbers. No invented claims.",
    task: i.task,
    language: i.lang,
    model: e.code,
    verifiedFacts: e.facts,
    glossary: cfg.glossary,
    custom: route.prompt,
    source,
  });
  let result: any;
  const usage = await db.log.findMany({
    where: { action: "usage", time: { gte: new Date(Date.now() - 86400000) } },
  });
  check(
    usage.reduce((sum, l) => sum + Number((l.snapshot as any).cost), 0) <
      cfg.budget,
    "Budget reached",
  );
  for (const name of [route.primary, route.backup]) {
    const m = cfg.models.find((x: any) => x.name === name && x.enabled);
    if (!m) continue;
    try {
      const { text, tokens } = await call(m, prompt);
      result = { name, tokens, cost: (tokens * m.rate) / 1000000 };
      await log(db, "worker", "usage", id, result);
      const obj = JSON.parse(text.replace(/^```(json)?|```$/g, "").trim());
      const nums = (s: string) =>
        JSON.stringify(
          s
            .match(
              /[-+]?\d+(?:[.,]\d+)?(?:\s*(?:bar|psi|MPa|kPa|rpm|kW|L\/min|cm³\/rev|mm|°C))?/gi,
            )
            ?.sort() || [],
        );
      for (const [k, v] of Object.entries(source)) {
        check(
          typeof obj[k] === "string" &&
            nums(v as string) === nums(obj[k]) &&
            (!(v as string).includes(e.code) || obj[k].includes(e.code)),
          "Technical mismatch",
        );
      }
      for (const k of Object.keys(source)) (out as any)[k] = obj[k];
      break;
    } catch {
      await log(db, "worker", "failedAttempt", id, { name });
      result = null;
    }
  }
  check(result, "Check providers or output");
  await transaction(async (t) => {
    check((await t.page.findUnique({ where: { id: en.id } })).rev === en.rev);
    await saveDraft(t, e.id, i.lang, content.parse(out), i.rev, "AI");
    await t.job.update({ where: { id }, data: { result, state: "DONE" } });
  });
}
export function startWorker() {
  new Worker(
    "hgp",
    async (j) => {
      try {
        await execute(j.data.id);
      } catch (err) {
        if (j.attemptsMade + 1 >= (j.opts.attempts || 1))
          await db.job.updateMany({
            where: { id: j.data.id, state: "WAITING" },
            data: { state: "FAILED" },
          });
        throw err;
      }
    },
    { connection },
  );
  if (env.SMTP_URL && env.MAIL_TO && env.MAIL_FROM) {
    const smtp = createTransport(env.SMTP_URL);
    let busy = false;
    setInterval(async () => {
      if (busy) return;
      busy = true;
      try {
        for (const x of await db.inquiry.findMany({
          where: { mail: "PENDING" },
          take: 20,
        })) {
          await smtp.sendMail({
            from: env.MAIL_FROM,
            to: env.MAIL_TO,
            subject: "New RFQ " + x.id,
            text: "Open the admin inbox to review " + x.id,
          });
          await db.inquiry.update({
            where: { id: x.id },
            data: { mail: "SENT" },
          });
        }
      } catch {
        console.warn("Mail pending");
      } finally {
        busy = false;
      }
    }, 30000);
  }
}
