import fs from "node:fs";
import { randomBytes } from "node:crypto";
const key = () => randomBytes(32).toString("hex");
fs.writeFileSync(
  ".env",
  fs
    .readFileSync(".env.example", "utf8")
    .replaceAll("LOCAL_PASSWORD", key())
    .replace(
      /^(JWT_SECRET|KEY_HEX|ADMIN_PASSWORD)=$/gm,
      (_, k) => k + "=" + key(),
    ),
  { flag: "wx", mode: 0o600 },
);
