import "dotenv/config";
import { spawn } from "node:child_process";
const children = [
  ["apps/api/dist/main.js"],
  ["apps/worker/dist/main.js"],
  ["apps/website/.output/server/index.mjs"],
  ["node_modules/vite/bin/vite.js", "preview", "apps/admin", "--port", "5173"],
].map((args) => spawn(process.execPath, args, { stdio: "inherit" }));
let closing = false;
function stop(code = 0) {
  if (closing) return;
  closing = true;
  for (const c of children) c.kill();
  process.exitCode = code;
}
children.forEach((c) => c.on("exit", (v) => stop(v || 0)));
process.on("SIGTERM", () => stop());
process.on("SIGINT", () => stop());
