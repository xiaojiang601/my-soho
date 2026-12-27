import "dotenv/config";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const site = "http://localhost:3000",
  api = "http://127.0.0.1:4000/api/v1/";
let token = "";
async function send(path, body, status, auth = token) {
  const r = await fetch(api + path, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      Authorization: "Bearer " + auth,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const data = await r.json();
  assert.equal(
    r.status,
    status || (body === undefined ? 200 : 201),
    path + " " + (data.message || "unexpected status"),
  );
  return data;
}
const credentials = {
  email: process.env.ADMIN_EMAIL,
  password: process.env.ADMIN_PASSWORD,
};
const code = "TEST-" + randomUUID().slice(0, 8).toUpperCase();
const item = {
  code,
  kind: "products",
  facts: {
    category: "hydraulic-gear-pumps",
    brand: "",
    series: "",
    specs: [{ name: "Test", value: "10", unit: "bar" }],
    assets: [],
    related: [],
  },
  internal: { supplier: "hidden-vendor", cost: "99" },
};
const draft = {
  title: code + " Pump",
  summary: "Technical review",
  body: "Controlled test content",
  alt: "",
  seoTitle: "",
  seoDescription: "",
  slug: "",
  source: "",
  author: "",
  index: true,
  locked: [],
};
const path = "/products/" + code.toLowerCase() + "/";
const html = async (path, status = 200) => {
  const r = await fetch(site + path, { redirect: "manual" });
  assert.equal(r.status, status, path);
  return r.text();
};
test("isolated local lifecycle", async (t) => {
  assert.equal(
    process.env.HGP_TEST,
    "1",
    "Use only a disposable database with HGP_TEST=1",
  );
  await t.test("authentication, rotation, revocation, sales role", async () => {
    await send("admin/entries", undefined, 401);
    const login = await send("auth/login", credentials);
    const session = await send("auth/refresh", { refresh: login.refresh });
    token = session.access;
    await send("admin/entries", undefined, 401, login.access);
    await send("auth/refresh", { refresh: login.refresh }, 401);
    const sales = { email: code + "@example.com", password: randomUUID() };
    await send("admin/users", { ...sales, role: "SALES", active: true });
    const s = await send("auth/login", sales);
    await send("admin/entries", item, 403, s.access);
    await send("admin/inquiries", undefined, 200, s.access);
  });
  const { id } = await send("admin/entries", item);
  const save = (lang, b, rev = 0) =>
    send("admin/draft/" + id + "/" + lang, { revision: 1, draft: b, rev });
  const act = (p, op, status) =>
    send("admin/workflow/" + p.id + "/" + op, { rev: p.rev }, status);
  let en, vi;
  await t.test("uniqueness, draft privacy, review gate", async () => {
    await send("admin/entries", item, 409);
    en = await save("en", draft);
    await act(en, "publish", 409);
    await html(path, 404);
    en = await act(en, "submit");
    await act(en, "submit", 409);
    en = await act(en, "publish");
  });
  await t.test("SSR, technical data, no private fields", async () => {
    const doc = await html(path);
    assert.ok(
      doc.includes(draft.body) &&
        doc.includes("10 bar") &&
        !doc.includes(item.internal.supplier),
    );
    assert.match(await html("/sitemaps/products-en.xml"), new RegExp(path));
  });
  await t.test("independent languages and cross-links", async () => {
    vi = await save("vi", { ...draft, title: code + " Bơm" });
    await html("/vi" + path, 404);
    vi = await act(await act(vi, "submit"), "publish");
    assert.match(await html(path), /hreflang="vi"/);
    assert.match(await html("/vi" + path), /Bơm/);
  });
  await t.test("live snapshot and redirect", async () => {
    en = await save(
      "en",
      { ...draft, slug: code + "-new", body: "next-publication" },
      en.rev,
    );
    assert.ok(!(await html(path)).includes("next-publication"));
    en = await act(await act(en, "submit"), "publish");
    await html(path, 301);
    await html(en.path);
  });
  await t.test("inquiry deduplication, sales note, validation", async () => {
    const rfq = {
      key: randomUUID(),
      email: "test@example.com",
      name: "Test",
      company: "",
      country: "VN",
      lang: "vi",
      lines: [{ model: code, qty: 3 }],
      message: "",
      source: path,
      referrer: "",
      utm: { source: "google", medium: "cpc", campaign: "test" },
    };
    const { reference } = await send("public/inquiries", rfq);
    assert.equal((await send("public/inquiries", rfq)).reference, reference);
    await send("public/inquiries", { ...rfq, email: "invalid" }, 422);
    await send("admin/inquiries/" + reference, {
      status: "QUOTED",
      owner: "team",
      note: "done",
    });
    const x = (await send("admin/inquiries")).find((x) => x.id === reference);
    assert.equal(x.notes[0].body, "done");
    assert.equal(x.payload.lines[0].model, code);
  });
  await t.test("unpublish, archive, logout", async () => {
    await act(vi, "unpublish");
    await html("/vi" + path, 404);
    await send("admin/archive/" + id, {});
    await html(en.path, 404);
    await send("auth/logout", {});
    await send("admin/entries", undefined, 401);
  });
});
test("private files reject public access", async () => {
  assert.equal(process.env.HGP_TEST, "1");
  const form = new FormData();
  form.set(
    "file",
    new Blob(["%PDF-1.4\n%%EOF"], { type: "application/pdf" }),
    "drawing.pdf",
  );
  const res = await fetch(api + "public/files", { method: "POST", body: form });
  assert.equal(res.status, 201);
  const { id } = await res.json();
  await send("public/files/" + id, undefined, 404, "");
  await send("admin/files/" + id, undefined, 401, "");
  const auth = await send("auth/login", credentials);
  const file = await fetch(api + "admin/files/" + id, {
    headers: { Authorization: "Bearer " + auth.access },
  });
  assert.equal(await file.text(), "%PDF-1.4\n%%EOF");
});
