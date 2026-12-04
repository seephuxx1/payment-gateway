import { readFileSync } from "node:fs";

export const ENV_PATH = new URL("../.env.local", import.meta.url);

/** โหลด .env.local เข้า process.env (ไม่ทับค่าที่ตั้งไว้แล้วใน environment) */
export function loadEnv() {
  let text = "";
  try {
    text = readFileSync(ENV_PATH, "utf8");
  } catch {
    return;
  }
  for (const line of text.split("\n")) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].trim();
  }
}
