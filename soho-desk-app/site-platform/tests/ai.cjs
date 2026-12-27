require("dotenv/config");
const assert = require("node:assert/strict");
assert.equal(process.env.HGP_TEST, "1");
const { execute } = require("../apps/api/dist/studio");
const { db } = require("../apps/api/dist/core");
const { randomUUID } = require("crypto");
async function test() {
  const dir = "http://localhost:4000/api/v1/";
  const auth = await fetch(dir + "auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: process.env.ADMIN_EMAIL,
      password: process.env.ADMIN_PASSWORD,
    }),
  }).then((r) => r.json());
  const headers = {
    Authorization: "Bearer " + auth.access,
    "Content-Type": "application/json",
  };
  const key = randomUUID();
  const model = {
    key,
    provider: "OpenAI",
    enabled: true,
    rate: 3,
    model: "fake",
  };
  const cfg = {
    models: [
      { ...model, name: "a" },
      { ...model, name: "b" },
    ],
    glossary: "",
    budget: 1,
    routes: { translate: { primary: "a", backup: "b", prompt: "" } },
  };
  const response = await fetch(dir + "admin/ai", {
    method: "POST",
    headers,
    body: JSON.stringify(cfg),
  });
  assert.equal(response.status, 201);
  const read = await fetch(dir + "admin/ai", { headers }).then((r) => r.text());
  assert.ok(!read.includes(key));
  assert.ok(
    !JSON.stringify(
      await db.setting.findUnique({ where: { key: "ai" } }),
    ).includes(key),
  );
  const draft = {
    title: "ABC",
    summary: "Test",
    body: "100 bar",
    seoTitle: "",
    seoDescription: "",
    alt: "",
    slug: "",
    index: true,
    author: "",
    source: "",
    locked: [],
  };
  const e = await db.entry.create({
    data: {
      code: key,
      kind: "products",
      internal: {},
      facts: {},
      pages: {
        create: [
          { lang: "en", draft },
          {
            lang: "vi",
            draft: { ...draft, title: "Locked", locked: ["title"] },
          },
        ],
      },
    },
  });
  const j = await db.job.create({
    data: {
      key,
      input: { id: e.id, task: "translate", lang: "vi", source: 1, rev: 1 },
    },
  });
  const mock = async (m, prompt) => {
    if (m.name === "a") throw Error("timeout");
    const source = JSON.parse(prompt).source;
    assert.ok(!("title" in source));
    return {
      text: JSON.stringify({ ...source, summary: "Kiểm tra" }),
      tokens: 60,
    };
  };
  await assert.rejects(
    execute(j.id, async (m, p) => ({
      text: (await mock(m, p)).text.replace("100", "101"),
      tokens: 1,
    })),
  );
  await execute(j.id, mock);
  const dest = await db.page.findFirst({
    where: { entryId: e.id, lang: "vi" },
  });
  assert.equal(dest.draft.title, "Locked");
  assert.equal(dest.draft.summary, "Kiểm tra");
  assert.equal(dest.state, "DRAFT");
  assert.equal(dest.path, null);
  console.log(
    "PASS encrypted config, masked response, invalid numbers, fallback, human lock, draft only",
  );
}
test()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
