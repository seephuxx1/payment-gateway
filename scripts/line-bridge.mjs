#!/usr/bin/env node
// อ่านข้อความ "เงินเข้า" ของธนาคารจาก LINE (ผ่าน API ภายในของ Chrome extension)
// แล้วส่งเข้า /api/webhooks/bank ของระบบเรา (เซ็น HMAC)
//
//   npm run line-bridge                  รันต่อเนื่อง
//   npm run line-bridge -- --once --dry  ดึงครั้งเดียวแล้วแสดงข้อความ ไม่ส่งเข้าระบบ (ไว้เช็กว่า token ใช้ได้)
//
// ⚠ ใช้ API ภายในที่ LINE ไม่ได้เปิดให้ใช้ — token หมดอายุประมาณทุก 7 วัน และมีความเสี่ยงต่อบัญชี
import { createHmac } from "node:crypto";
import { loadEnv } from "./_env.mjs";
import { messageToBankText } from "./line-flex.mjs";

loadEnv();
const env = process.env;
const args = process.argv.slice(2);
const ONCE = args.includes("--once");
const DRY = args.includes("--dry");

const need = ["LINE_ACCESS_TOKEN", "LINE_LCT", "LINE_HMAC", "LINE_BANK_CHAT_ID"];
if (!DRY) need.push("BANK_WEBHOOK_SECRET");
const missing = need.filter((k) => !env[k]);
if (missing.length) {
  console.error(`ขาดค่าใน .env.local: ${missing.join(", ")}\nรัน  npm run line-import  เพื่อนำ session ของ LINE เข้า`);
  process.exit(1);
}

const LINE_URL = "https://line-chrome-gw.line-apps.com/api/talk/thrift/Talk/TalkService/getRecentMessagesV2";
const WEBHOOK = `${env.WEBHOOK_URL ?? "http://localhost:3000"}/api/webhooks/bank`;
const CHAT_ID = env.LINE_BANK_CHAT_ID;
const POLL_MS = Number(env.LINE_POLL_SECONDS ?? 5) * 1000;
// ย้อนดูข้อความย้อนหลังตอนเริ่ม เผื่อเงินเข้าตอนโปรแกรมดับ (ระบบฝั่งเรากันซ้ำด้วย eventId อยู่แล้ว)
const LOOKBACK_MS = Number(env.LINE_LOOKBACK_MINUTES ?? 20) * 60_000;
const startedAt = Date.now();
const seen = new Set();

const ts = () => new Date().toLocaleTimeString("th-TH", { timeZone: "Asia/Bangkok" });
const log = (...a) => console.log(`[${ts()}]`, ...a);

class LineAuthError extends Error {}

async function fetchMessages() {
  const res = await fetch(LINE_URL, {
    method: "POST",
    headers: {
      accept: "application/json, text/plain, */*",
      "accept-language": "en-US",
      "content-type": "application/json",
      cookie: `lct=${env.LINE_LCT}`,
      origin: env.LINE_ORIGIN ?? "chrome-extension://ophjlpahpchlmihnnnihgmmeilfjmjjc",
      "user-agent":
        env.LINE_USER_AGENT ??
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36",
      "x-hmac": env.LINE_HMAC,
      "x-lal": "en_US",
      "x-line-access": env.LINE_ACCESS_TOKEN,
      "x-line-chrome-version": env.LINE_CHROME_VERSION ?? "3.7.2",
    },
    // ต้องเหมือน body ที่ตอน capture เป๊ะ เพราะ x-hmac คำนวณจาก body
    body: JSON.stringify([CHAT_ID, 50]),
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`LINE ตอบกลับไม่ใช่ JSON (HTTP ${res.status})`);
  }
  if (res.status === 401 || res.status === 403 || (json.code !== undefined && json.code !== 0)) {
    throw new LineAuthError(`LINE ปฏิเสธ (HTTP ${res.status}, code ${json.code}, ${json.message ?? ""})`);
  }
  return Array.isArray(json.data) ? json.data : [];
}

async function postToSystem(msg, text) {
  const body = JSON.stringify({ eventId: `line-${msg.id}`, text });
  const signature = createHmac("sha256", env.BANK_WEBHOOK_SECRET).update(body).digest("hex");
  const res = await fetch(WEBHOOK, {
    method: "POST",
    headers: { "content-type": "application/json", "x-signature": signature },
    body,
  });
  return { status: res.status, body: await res.text() };
}

async function tick() {
  const messages = (await fetchMessages())
    // เฉพาะข้อความจากธนาคาร: อ่านยอดจาก Flex (KBank Live) หรือ ALT_TEXT (ข้อความตรงๆ) แล้วแปลงเป็นข้อความมาตรฐาน
    .filter((m) => m.from === CHAT_ID)
    .map((m) => ({ m, text: messageToBankText(m) }))
    .filter((x) => x.text && /ฝาก\/รับเงิน|ถอน\/โอนเงิน/.test(x.text))
    .sort((a, b) => Number(a.m.createdTime) - Number(b.m.createdTime));

  if (DRY) {
    log(`พบรายการเงินเข้า/ออก ${messages.length} รายการ (ล่าสุด 5 รายการ):`);
    for (const { m, text } of messages.slice(-5)) {
      console.log("  ", new Date(Number(m.createdTime)).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" }), "|", text);
    }
    return messages.length;
  }

  for (const { m, text } of messages) {
    // ส่งเฉพาะเงินเข้า (รายการโอน/ถอนไม่เกี่ยวกับการเติมเงิน)
    if (!text.includes("ฝาก/รับเงิน")) continue;
    if (seen.has(m.id) || Number(m.createdTime) < startedAt - LOOKBACK_MS) continue;
    try {
      const r = await postToSystem(m, text);
      seen.add(m.id); // ส่งถึงระบบแล้ว (ผลลัพธ์อะไรก็ตาม) ไม่ต้องส่งซ้ำ
      log(`ส่งเข้าระบบ: "${text}" -> ${r.status} ${r.body}`);
    } catch (err) {
      log(`ส่งเข้าระบบไม่ได้ (${err.message}) — จะลองใหม่รอบหน้า`);
    }
  }
  return messages.length;
}

let stopped = false;
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => ((stopped = true), console.log("\nหยุดการทำงาน")));

log(`เริ่มอ่าน LINE ทุก ${POLL_MS / 1000} วินาที${DRY ? " (dry-run)" : ` -> ${WEBHOOK}`}`);
let backoff = POLL_MS;
let lastHeartbeat = 0;
while (!stopped) {
  try {
    const n = await tick();
    backoff = POLL_MS;
    if (Date.now() - lastHeartbeat > 60_000) {
      lastHeartbeat = Date.now();
      if (!DRY) log(`ปกติ (เห็นข้อความธนาคาร ${n} รายการ)`);
    }
  } catch (err) {
    if (err instanceof LineAuthError) {
      log(`✗ ${err.message}\n   token/x-hmac อาจหมดอายุ → capture ใหม่แล้วรัน  npm run line-import`);
      backoff = 30_000;
    } else {
      log(`✗ ${err.message}`);
      backoff = Math.min(backoff * 2, 60_000);
    }
  }
  if (ONCE) break;
  await new Promise((r) => setTimeout(r, backoff));
}
