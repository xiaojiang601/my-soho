import {readFileSync} from 'node:fs';
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { z } from "zod";
import { createHash, randomBytes } from "crypto";
import { JwtService } from "@nestjs/jwt";
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
  ForbiddenException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";
export const db = new PrismaClient(),
  env = process.env;
if (
  !env.JWT_SECRET ||
  env.JWT_SECRET.length < 40 ||
  !env.KEY_HEX?.match(/^[0-9a-f]{64}$/)
)
  throw Error("Run node init.mjs or configure secrets");
export const jwt = new JwtService({ secret: env.JWT_SECRET }),
  digest = (s: string) => createHash("sha256").update(s).digest("hex");
export const roles = [
  "SUPER_ADMIN",
  "ADMIN",
  "PRODUCT_MANAGER",
  "CONTENT_EDITOR",
  "TRANSLATOR",
  "REVIEWER",
  "SALES",
] as const;
export function allow(r: any, ...extra: string[]) {
  if (!["SUPER_ADMIN", "ADMIN", ...extra].includes(r.user.role))
    throw new ForbiddenException();
}
@Injectable()
export class Guard implements CanActivate {
  private readonly deskKey = env.DESK_LOCAL === '1' ? readFileSync('.env.desk-key','utf8') : '';

  async canActivate(c: ExecutionContext) {
    const req = c.switchToHttp().getRequest();
    if (env.DESK_LOCAL === '1') {
      if (!/^[a-f0-9]{64}$/.test(this.deskKey) || req.headers['x-desk-key'] !== this.deskKey)
        throw new UnauthorizedException();
      const owner = await db.user.findUnique({where:{email:env.ADMIN_EMAIL!.toLowerCase()}});
      if (!owner?.active || owner.role !== 'SUPER_ADMIN') throw new ForbiddenException();
      req.user = owner;
      return true;
    }
    let s;
    try {
      s = jwt.verify(req.headers.authorization?.split(" ")[1]).sid;
    } catch {
      throw new UnauthorizedException();
    }
    if (!s) throw new UnauthorizedException();
    const session = await db.session.findUnique({
      where: { token: s },
      include: { user: true },
    });
    if (!session?.user.active || session.expires < new Date())
      throw new UnauthorizedException();
    req.user = session.user;
    req.sid = s;
    return true;
  }
}
export async function issue(user: any, old?: string) {
  const refresh = randomBytes(48).toString("hex"),
    token = digest(refresh);
  await db.$transaction(async (t) => {
    if (old && !(await t.session.deleteMany({ where: { token: old } })).count)
      throw new UnauthorizedException();
    await t.session.create({
      data: {
        userId: user.id,
        token,
        expires: new Date(Date.now() + 604800000),
      },
    });
  });
  return {
    access: jwt.sign({ sid: token }, { expiresIn: "15m" }),
    refresh,
    role: user.role,
    email: user.email,
  };
}
export const log = (
  t: any,
  actor: string,
  action: string,
  target: string,
  snapshot?: any,
) => t.log.create({ data: { actor, action, target, snapshot } });
export const languages = ["en", "vi", "id", "th", "ms", "zh-cn"],
  locale = z.string().regex(/^[a-z]{2}(-[a-z]{2})?$/);
export async function langs() {
  return (
    ((await db.setting.findUnique({ where: { key: "languages" } }))
      ?.value as string[]) || languages
  );
}
export const slug = (v: string) =>
  v
    .normalize("NFKD")
    .toLowerCase()
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");
const str = z.string().trim().max(400),
  code = str.min(1);
export const entry = z.object({
  kind: z.enum(["products", "categories", "articles", "solutions", "pages"]),
  code: code.transform((v) => v.toUpperCase()),
  facts: z.object({
    category: str,
    categoryName: str.optional(),
    productType: str.optional(),
    series: str,
    brand: str,
    specs: z.array(z.object({ name: code, value: code, unit: str })),
    related: z.array(str),
    assets: z.array(z.string().uuid()),
  }),
  internal: z.object({ supplier: str, cost: str }),
  revision: z.number().int().optional(),
});
export const content = z.object({
  title: code,
  summary: z.string().max(2000),
  body: z.string().max(80000),
  seoTitle: str,
  seoDescription: str,
  alt: str,
  slug: str,
  source: str,
  author: str,
  index: z.boolean(),
  locked: z.array(str),
});
export const transaction = <T>(fn: (t: any) => Promise<T>) =>
  db.$transaction(fn, { isolationLevel: "Serializable" });
export function check(ok: any, msg = "Conflict"): asserts ok {
  if (!ok) throw new ConflictException(msg);
}
export function found<T>(v: T | null | undefined): T {
  if (!v) throw new NotFoundException();
  return v;
}
export async function saveDraft(
  t: any,
  entryId: string,
  lang: string,
  draft: any,
  rev: number,
  actor: string,
) {
  const where = { entryId_lang: { entryId, lang } };
  const prev = await t.page.findUnique({ where });
  check((prev?.rev || 0) === rev, "Version conflict");
  const en = await t.page.findUnique({
    where: { entryId_lang: { entryId, lang: "en" } },
  });
  check(lang === "en" || en, "Create English first");
  const data = {
    draft,
    sourceRev: en?.rev || 0,
    state: "DRAFT",
    reviewer: null,
  };
  const page = await t.page.upsert({
    where,
    create: { entryId, lang, ...data },
    update: { ...data, rev: { increment: 1 } },
  });
  await log(t, actor, "draft", page.id, draft);
  return page;
}
