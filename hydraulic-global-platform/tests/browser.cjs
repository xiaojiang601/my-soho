require("dotenv/config");
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
async function run() {
  assert.equal(process.env.HGP_TEST, "1");
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || undefined,
    args: ["--no-sandbox"],
  });
  try {
    const p = await browser.newPage();
    p.setDefaultTimeout(5500);
    p.on("pageerror", (e) => console.log("Browser error", e.message));
    p.on("response", (r) => {
      if (r.status() >= 400) console.log(r.status(), r.url());
    });
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).click();
    const code = "UI-" + Date.now();
    await p.goto("http://localhost:5173");
    await p.locator("input[type=email]").fill(process.env.ADMIN_EMAIL);
    await p.locator("input[type=password]").fill(process.env.ADMIN_PASSWORD);
    await click("登录");
    await click("＋ 新增产品");
    await p.getByPlaceholder("唯一型号或代码").fill(code);
    await p
      .locator("input.wide")
      .first()
      .fill(code + " pump");
    await p.locator("textarea").nth(-2).fill("Test description");
    await p.locator("textarea").last().fill("Test specification");
    await p.getByText("保存草稿", { exact: true }).first().click();
    await click("提交审核");
    await click("批准并发布");
    await clickReady();
    async function clickReady() {
      await p.getByText("下架", { exact: true }).waitFor();
    }
    console.log("published", code);
    const w = await browser.newPage({ viewport: { width: 390, height: 800 } });
    w.on("pageerror", (e) => console.log(e.message));
    w.on("console", (m) => console.log(m.type(), m.text().slice(0, 120)));
    w.on("requestfailed", (r) => console.log(r.url(), r.failure()));
    w.setDefaultTimeout(5000);
    const resp = await w.goto(
      "http://localhost:3000/products/" + code.toLowerCase() + "/",
    );
    assert.equal(resp.status(), 200);
    await w.waitForLoadState("networkidle");
    await w.locator("aside a[href*=model]").click();
    await w.waitForSelector("form input");
    for (const [i, v] of [
      "Name",
      "buyer@example.com",
      "Store",
      "Vietnam",
    ].entries())
      await w.locator("form input").nth(i).fill(v);
    assert.equal(await w.locator("form input").nth(4).inputValue(), code);
    await w.getByText("Send inquiry", { exact: true }).click();
    await w.locator("[role=status]").waitFor();
    await click("询盘跟进");
    await p.getByText(code + " × 1", { exact: true }).waitFor();
    console.log("mobile RFQ received");
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
