// Run only against the isolated integration database, after ai.cjs.
require("dotenv/config");
const assert = require("node:assert/strict"),
  { spawn } = require("node:child_process"),
  { createServer } = require("node:net");
assert.equal(process.env.HGP_TEST, "1");
const { db } = require("../apps/api/dist/core");
const { randomUUID } = require("node:crypto");
const messages = [];
const server = createServer((socket) => {
  socket.write("220 local.test\r\n");
  let buffer = "",
    data = false;
  socket.on("data", (chunk) => {
    buffer += chunk.toString();
    while (buffer.includes("\r\n")) {
      const index = buffer.indexOf("\r\n"),
        line = buffer.slice(0, index);
      buffer = buffer.slice(index + 2);
      if (data && line !== ".") {
        if (line.startsWith("Subject:")) messages.push(line);
        continue;
      }
      if (line === "DATA") {
        data = true;
        socket.write("354 continue\r\n");
      } else if (line === "QUIT") {
        socket.end("221 bye\r\n");
      } else {
        data = false;
        socket.write("250 OK\r\n");
      }
    }
  });
});
const base = "http://127.0.0.1:4000/api/v1/";
async function test() {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  const cfg = (await db.setting.findUnique({ where: { key: "ai" } })).value;
  assert.equal(cfg.models[0].model, "fake");
  assert.deepEqual(Object.keys(cfg.routes), ["translate"]);
  const inquiry = await db.inquiry.create({
    data: { key: randomUUID(), payload: {name:"SMTP test",lines:[],utm:{source:"test"}} },
  });
  const page = await db.page.findFirst({
    where: { lang: "vi", draft: { path: ["title"], equals: "Locked" } },
  });
  const auth = await fetch(base + "auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: process.env.ADMIN_EMAIL,
      password: process.env.ADMIN_PASSWORD,
    }),
  }).then((r) => r.json());
  const post = () =>
    fetch(base + "admin/ai/jobs", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + auth.access,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ task: "seo", lang: "vi", id: page.entryId }),
    }).then((r) => r.json());
  const j = await post();
  assert.ok(j.id);
  assert.equal((await post()).id, j.id);
  const worker = spawn(process.execPath, ["apps/worker/dist/main.js"], {
    env: {
      ...process.env,
      SMTP_URL: "smtp://127.0.0.1:" + port,
      MAIL_FROM: "from@example.com",
      MAIL_TO: "to@example.com",
    },
    stdio: "inherit",
  });
  try {
    for (let n = 0; n < 42; n++) {
      await new Promise((r) => setTimeout(r, 1000));
      if (messages.some((x) => x.includes(inquiry.id))) break;
    }
    assert.equal(
      (await db.job.findUnique({ where: { id: j.id } })).state,
      "FAILED",
    );
    assert.equal(
      (await db.inquiry.findUnique({ where: { id: inquiry.id } })).mail,
      "SENT",
    );
    assert.ok(messages.some((x) => x.includes(inquiry.id)));
    console.log(
      "PASS real worker, Redis deduplication, missing route retries, SMTP to local stub",
    );
  } finally {
    worker.kill();
    server.close();
  }
}
test()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
