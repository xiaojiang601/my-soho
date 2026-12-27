import fs from "node:fs";
import { randomBytes } from "node:crypto";
const key = () => randomBytes(32).toString("hex");
const local = process.argv.includes("--desk");
const template = fs.readFileSync(".env.example","utf8");
const config = local ? template.replaceAll("127.0.0.1:5432","127.0.0.1:15438")
  .replaceAll("localhost:5173","127.0.0.1:15178")
  .replaceAll("localhost:4000","127.0.0.1:14008")
  .replaceAll("127.0.0.1:6379","127.0.0.1:16388") : template;
fs.writeFileSync(
  ".env",
  config
    .replaceAll("LOCAL_PASSWORD", key())
    .replace(
      /^(JWT_SECRET|KEY_HEX|ADMIN_PASSWORD)=$/gm,
      (_, k) => k + "=" + key(),
    ),
  { flag: "wx", mode: 0o600 },
);
