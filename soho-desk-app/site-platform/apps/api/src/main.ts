import "reflect-metadata";
import { db, env, roles, issue, allow, Guard, digest, log } from "./core";
import { NestFactory, APP_GUARD } from "@nestjs/core";
import {
  Controller,
  Post,
  Body,
  Req,
  Get,
  Module,
  UseGuards,
  UnauthorizedException,
  Catch,
  HttpException,
  ArgumentsHost,
  ForbiddenException,
} from "@nestjs/common";
import { ThrottlerModule, ThrottlerGuard, Throttle } from "@nestjs/throttler";
import { z } from "zod";
import { compare, hash } from "bcryptjs";
import { Catalogue, Editor } from "./catalogue";
import { Sales, PublicForm } from "./sales";
import { SearchStats } from "./search";
import { Studio } from "./studio";
const credentials = z.object({
  email: z.string().email().toLowerCase(),
  password: z.string().min(12).max(64),
});
@Controller()
class Access {
  @Get("health") async health() {
    await db.$queryRaw`SELECT 1`;
    return { ok: true };
  }
  @Post("auth/login")
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async login(@Body() b: any) {
    if (env.DESK_LOCAL === '1') throw new ForbiddenException();
    const { email, password } = credentials.parse(b);
    const u = await db.user.findUnique({ where: { email } });
    if (!u?.active || !(await compare(password, u.hash)))
      throw new UnauthorizedException();
    await log(db, email, "login", u.id);
    return issue(u);
  }
  @Post("auth/refresh") async refresh(@Body("refresh") raw: string) {
    if (env.DESK_LOCAL === '1') throw new ForbiddenException();
    const token = digest(z.string().length(96).parse(raw));
    const s = await db.session.findUnique({
      where: { token },
      include: { user: true },
    });
    if (!s?.user.active || s.expires < new Date())
      throw new UnauthorizedException();
    return issue(s.user, token);
  }
  @Post("auth/logout") @UseGuards(Guard) async logout(@Req() r: any) {
    return db.session.deleteMany({ where: { token: r.sid } });
  }
  @Get("admin/users") @UseGuards(Guard) users(@Req() r: any) {
    allow(r);
    return db.user.findMany({
      select: { email: true, role: true, active: true },
    });
  }
  @Post("admin/users") @UseGuards(Guard) async set(
    @Req() r: any,
    @Body() b: any,
  ) {
    if (r.user.role !== "SUPER_ADMIN") throw new ForbiddenException();
    const { email, password, ...values } = credentials
      .extend({ role: z.enum(roles), active: z.boolean() })
      .parse(b);
    if (email === r.user.email) throw new ForbiddenException();
    const data = { ...values, hash: await hash(password, 12) };
    return db.$transaction(async (t) => {
      const u = await t.user.upsert({
        where: { email },
        create: { email, ...data },
        update: data,
      });
      await t.session.deleteMany({ where: { userId: u.id } });
      await log(t, r.user.email, "user", email, values);
      return { email };
    });
  }
  @Get("admin/logs") @UseGuards(Guard) logs(@Req() r: any) {
    allow(r);
    return db.log.findMany({ orderBy: { time: "desc" }, take: 150 });
  }
}
@Catch()
class Errors {
  catch(e: any, h: ArgumentsHost) {
    const status =
      e instanceof HttpException
        ? e.getStatus()
        : e instanceof z.ZodError
          ? 422
          : ["P2002", "P2034"].includes(e.code)
            ? 409
            : e.code === "P2025"
              ? 404
              : 500;
    if (status === 500) console.error(e.name, e.code);
    h.switchToHttp()
      .getResponse()
      .status(status)
      .json({
        message:
          e instanceof HttpException
            ? e.message
            : e instanceof z.ZodError
              ? e.issues[0].path.join(".") + " " + e.issues[0].message
              : status === 409
                ? "Duplicate or conflicting data"
                : "Request failed",
      });
  }
}
@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: 60000, limit: 300 }])],
  providers: [Guard, { provide: APP_GUARD, useClass: ThrottlerGuard }],
  controllers: [SearchStats, Access, Catalogue, Editor, Sales, PublicForm, Studio],
})
class App {}
async function run() {
  if (!(await db.user.count())) {
    const { email, password } = credentials.parse({
      email: env.ADMIN_EMAIL,
      password: env.ADMIN_PASSWORD,
    });
    await db.user.create({
      data: { email, hash: await hash(password, 12), role: "SUPER_ADMIN" },
    });
  }
  const app = await NestFactory.create(App);
  if (env.TRUST_PROXY === "1")
    app.getHttpAdapter().getInstance().set("trust proxy", 1);
  if (env.DESK_LOCAL === '1') app.use((req:any,res:any,next:any) => {
    if (/^\/api\/v1\/(auth|admin\/users)(\/|$)/i.test(req.path)) return res.sendStatus(403);
    next();
  });
  app.setGlobalPrefix("api/v1");
  app.useGlobalFilters(new Errors());
  app.enableCors({ origin: [env.SITE_URL!, env.ADMIN_URL!] });
  if (env.DESK_LOCAL === "1") await app.listen(14008, "127.0.0.1");
  else await app.listen(4000);
}
run();
