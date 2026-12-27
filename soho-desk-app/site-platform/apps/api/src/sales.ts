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
  searchId: z.string().uuid().optional().catch(undefined),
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
  limits: { fileSize: 50 * 1024 * 1024 },
});
async function store(f: any, priv: boolean) {
  const buf: any = Buffer.isBuffer(f?.buffer)
    ? f.buffer
    : Buffer.alloc(0);
  const hex = buf.toString("hex", 0, 12);
  let type = "";
  if (hex.startsWith("255044462d")) type = "application/pdf";
  else if (hex.startsWith("ffd8ff")) type = "image/jpeg";
  else if (hex.startsWith("89504e470d0a1a0a")) type = "image/png";
  else if (hex.startsWith("1a45dfa3")) type = "video/webm";
  else if (buf.length >= 12 && buf.toString("latin1", 4, 8) === "ftyp")
    type = buf.toString("latin1", 8, 11).startsWith("qt")
      ? "video/quicktime"
      : "video/mp4";
  const mimes: Record<string, string[]> = {
    "application/pdf": ["application/pdf"],
    "image/jpeg": ["image/jpeg", "image/jpg", "image/pjpeg"],
    "image/png": ["image/png"],
    "video/mp4": ["video/mp4", "application/octet-stream"],
    "video/webm": ["video/webm", "application/octet-stream"],
    "video/quicktime": ["video/quicktime", "video/mp4", "application/octet-stream"],
  };
  check(
    type &&
      mimes[type]?.includes(f.mimetype || "application/octet-stream"),
    "PDF PNG JPEG MP4 WEBM MOV only",
  );
  const id = randomUUID();
  if (storage)
    await storage.send(
      new PutObjectCommand({
        Bucket,
        Key: objectKey(id, priv),
        Body: buf,
        ContentType: type,
      }),
    );
  return db.asset.create({
    data: {
      name: String(f.originalname || "").slice(0, 150),
      type,
      private: priv,
      id,
      data: storage ? Buffer.alloc(0) : buf,
    },
    select: { id: true, name: true },
  });
}
async function file(id: string, res: any, priv: boolean, allowAny = false) {
  const a = found(
    await db.asset.findFirst({
      where: allowAny ? { id } : { id, private: priv },
    }),
  );
  const isPriv = a.private;
  let data = Buffer.from(a.data);
  if (!data.length) {
    const response = await found(storage).send(
      new GetObjectCommand({ Bucket, Key: objectKey(id, isPriv) }),
    );
    data = Buffer.from(await found(response.Body).transformToByteArray());
  }
  const headers: Record<string, string> = {
    "Cache-Control":
      allowAny || isPriv ? "private,no-store" : "public,max-age=86400",
    "Content-Type": a.type,
    "X-Content-Type-Options": "nosniff",
    "Content-Disposition":
      isPriv || a.type === "application/pdf" ? "attachment" : "inline",
    "Accept-Ranges": "bytes",
  };
  const req = res.req;
  if (req?.method === "HEAD") {
    res
      .set({ ...headers, "Content-Length": String(data.length) })
      .status(200)
      .end();
    return;
  }
  const range = req?.headers?.range;
  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(String(range).trim());
    if (m) {
      let start = m[1] ? Number(m[1]) : NaN;
      let end = m[2] ? Number(m[2]) : NaN;
      if (Number.isNaN(start) && !Number.isNaN(end)) {
        start = Math.max(0, data.length - end);
        end = data.length - 1;
      } else if (!Number.isNaN(start) && Number.isNaN(end)) {
        end = data.length - 1;
      }
      if (
        Number.isNaN(start) ||
        Number.isNaN(end) ||
        start > end ||
        start >= data.length
      ) {
        res.status(416).set({ "Content-Range": `bytes */${data.length}` }).end();
        return;
      }
      end = Math.min(end, data.length - 1);
      const chunk = data.subarray(start, end + 1);
      res
        .set({
          ...headers,
          "Content-Range": `bytes ${start}-${end}/${data.length}`,
          "Content-Length": String(chunk.length),
        })
        .status(206)
        .send(chunk);
      return;
    }
  }
  res.set({ ...headers, "Content-Length": String(data.length) }).send(data);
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
    return file(id, res, true, true);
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
