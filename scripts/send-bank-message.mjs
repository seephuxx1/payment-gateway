#!/usr/bin/env node
// ส่งข้อความ "เงินเข้า" จำลองเข้า webhook (เซ็น HMAC เหมือนที่ตัวดักแจ้งเตือนมือถือจะทำ)
// ใช้ทดสอบ pipeline หลังบ้านโดยไม่ต้องมีแอปมือถือ
//
//   node scripts/send-bank-message.mjs 10.56
//   node scripts/send-bank-message.mjs 10.56 --url http://localhost:3000 --mask xxx-x-x1123-x
//
// อ่าน BANK_WEBHOOK_SECRET จาก .env.local (หรือจาก env ที่ตั้งไว้)
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";

const args = process.argv.slice(2);
const flag = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};
const amount = args.find((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"));
if (!amount || !/^\d+(\.\d{1,2})?$/.test(amount)) {
  console.error("usage: node scripts/send-bank-message.mjs <amount e.g. 10.56> [--url URL] [--mask xxx-x-x1123-x]");
  process.exit(1);
}

let secret = process.env.BANK_WEBHOOK_SECRET;
if (!secret) {
  try {
    const env = readFileSync(new URL("../.env.local", import.meta.url), "utf8");
    secret = /^BANK_WEBHOOK_SECRET=(.*)$/m.exec(env)?.[1]?.trim();
  } catch {}
}
if (!secret) {
  console.error("BANK_WEBHOOK_SECRET not found (.env.local or env)");
  process.exit(1);
}

const url = flag("url", "http://localhost:3000");
// เลขบัญชีรับเงินที่ธนาคารปิดบางหลัก — ต้องตรงกับบัญชีที่ตั้งค่าไว้ (ค่าเริ่มต้นตามข้อความ LINE ที่เคยเห็น)
const mask = flag("mask", "xxx-x-x1123-x");
const formatted = Number(amount).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const body = JSON.stringify({
  eventId: `manual-${Date.now()}`,
  text: `บัญชีหลัก(${mask}) ฝาก/รับเงิน ${formatted} บาท (รับโอนเงิน)`,
});
const signature = createHmac("sha256", secret).update(body).digest("hex");

const res = await fetch(`${url}/api/webhooks/bank`, {
  method: "POST",
  headers: { "content-type": "application/json", "x-signature": signature },
  body,
});
console.log(res.status, await res.text());
