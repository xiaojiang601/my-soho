import {
  db,
  Guard,
  allow,
  found,
  check,
  transaction,
  log,
  locale,
} from "./core";
import {
  UseInterceptors,
  UploadedFile,
  Controller,
  Get,
  Post,
  Body,
  Param,
  UseGuards,
  Req,
  Res,
} from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { FileInterceptor } from "@nestjs/platform-express";
import { z } from "zod";
import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { randomUUID } from "node:crypto";
const Bucket = process.env.S3_BUCKET;
const storage = Bucket
  ? new S3Client({
      region: process.env.AWS_REGION || "us-east-1",
      endpoint: process.env.S3_ENDPOINT || undefined,
      forcePathStyle: true,
    })
  : null;
const objectKey = (id: string, priv: boolean) =>
  (priv ? "rfq/" : "catalog/") + id;
const short = z.string().trim().max(200);
const form = z.object({
  key: z.string().uuid(),
  name: short.min(1),
  email: short.email(),
  company: short,
  country: short.min(1),
  lang: locale,
  message: z.string().max(4000),
  lines: z
    .array(
      z.object({
        model: short.min(1),
        qty: z.number().int().positive().max(99999999),
      }),
    )
    .min(1)
    .max(30),
  source: z.string().max(1500),
  referrer: z.string().max(1500),
  utm: z.object({ source: short, medium: short, campaign: short }),
  attachment: z.string().uuid().optional(),
});
const upload = FileInterceptor("file", {
  limits: { fileSize: 5 * 1024 * 1024 },
});
async function store(f: any, priv: boolean) {
  const types: Record<string, string> = {
    "255044462d": "application/pdf",
    ffd8ff: "image/jpeg",
    "89504e470d0a1a0a": "image/png",
  };
  const key = Object.keys(types).find((k) =>
    f?.buffer.toString("hex", 0, 8).startsWith(k),
  );
  check(key && types[key] === f.mimetype, "PDF PNG JPEG only");
  const id = randomUUID();
  if (storage)
    await storage.send(
      new PutObjectCommand({
        Bucket,
        Key: objectKey(id, priv),
        Body: f.buffer,
        ContentType: f.mimetype,
      }),
    );
  return db.asset.create({
    data: {
      name: f.originalname.slice(0, 150),
      type: types[key],
      private: priv,
      id,
      data: storage ? Buffer.alloc(0) : f.buffer,
    },
    select: { id: true, name: true },
  });
}
async function file(id: string, res: any, priv: boolean) {
  const a = found(await db.asset.findFirst({ where: { id, private: priv } }));
  let data = Buffer.from(a.data);
  if (!data.length) {
    const response = await found(storage).send(
      new GetObjectCommand({ Bucket, Key: objectKey(id, priv) }),
    );
    data = Buffer.from(await found(response.Body).transformToByteArray());
  }
  res
    .set({
      "Cache-Control": priv ? "private,no-store" : "public,max-age=86400",
      "Content-Type": a.type,
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition":
        priv || a.type === "application/pdf" ? "attachment" : "inline",
    })
    .send(data);
}
@Controller("public")
export class PublicForm {
  @Post("files")
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @UseInterceptors(upload)
  attach(@UploadedFile() f: any) {
    return store(f, true);
  }
  @Get("files/:id") read(@Param("id") id: string, @Res() res: any) {
    return file(id, res, false);
  }
  @Post("inquiries")
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  async submit(@Body() b: any) {
    const { key, ...payload } = form.parse(b);
    if (payload.attachment)
      found(
        await db.asset.findFirst({
          where: { id: payload.attachment, private: true },
          select: { id: true },
        }),
      );
    const row = await db.inquiry.upsert({
      where: { key },
      create: { key, payload },
      update: {},
      select: { id: true },
    });
    return { reference: row.id };
  }
}
@Controller("admin")
@UseGuards(Guard)
export class Sales {
  @Post("files") @UseInterceptors(upload) add(
    @Req() r: any,
    @UploadedFile() f: any,
  ) {
    allow(r, "PRODUCT_MANAGER", "CONTENT_EDITOR");
    return store(f, false);
  }
  @Get("files/:id") read(
    @Req() r: any,
    @Param("id") id: string,
    @Res() res: any,
  ) {
    allow(r, "SALES");
    return file(id, res, true);
  }
  @Get("inquiries") list(@Req() r: any) {
    allow(r, "SALES");
    return db.inquiry.findMany({
      include: { notes: { orderBy: { time: "asc" } } },
      orderBy: { created: "desc" },
    });
  }
  @Post("inquiries/:id") update(
    @Req() r: any,
    @Param("id") id: string,
    @Body() b: any,
  ) {
    allow(r, "SALES");
    const { note, ...data } = z
      .object({
        note: z.string().max(3000),
        owner: short,
        status: z.enum([
          "NEW",
          "CONTACTED",
          "QUALIFIED",
          "QUOTED",
          "NEGOTIATING",
          "WON",
          "LOST",
          "SPAM",
        ]),
      })
      .parse(b);
    return transaction(async (t) => {
      await t.inquiry.update({
        where: { id },
        data: {
          ...data,
          notes: { create: { actor: r.user.email, body: note || data.status } },
        },
      });
      return log(t, r.user.email, "followup", id, data);
    });
  }
}
