#!/usr/bin/env node
// นำ session ของ LINE (จาก Chrome extension) เข้า .env.local โดยไม่ต้องวาง token ในแชต
//
// วิธีใช้:
//   1) เปิด LINE extension -> DevTools (F12) -> Network -> เปิดแชตของ "ธนาคาร" (เช่น KBank)
//   2) คลิกขวาที่ request ชื่อ getRecentMessagesV2 -> Copy -> Copy as cURL (bash)
//   3) วางลงไฟล์ line-curl.txt ในโฟลเดอร์โปรเจกต์ แล้วรัน:  npm run line-import
//   4) ลบไฟล์ line-curl.txt ทิ้ง (มี token อยู่)
import { readFileSync, writeFileSync } from "node:fs";
import { ENV_PATH } from "./_env.mjs";

const file = process.argv[2] ?? "line-curl.txt";
let text;
try {
  text = readFileSync(file, "utf8").replace(/\\\r?\n/g, " ");
} catch {
  console.error(`อ่านไฟล์ ${file} ไม่ได้ — วาง "Copy as cURL" ของ getRecentMessagesV2 ลงไฟล์นี้ก่อน`);
  process.exit(1);
}

// รองรับ cURL หลายรูปแบบ: curl 'url' / curl --url 'url', -H / --header, -b / --cookie, ' หรือ ", $'...'
const get = (re) => re.exec(text)?.[1];
const url = get(/(https:\/\/[^\s'"]*getRecentMessagesV2[^\s'"]*)/);
if (!url) {
  console.error("ไม่พบ URL ของ getRecentMessagesV2 ใน cURL (ต้องเลือก request ชื่อนี้ในแท็บ Network)");
  process.exit(1);
}
const header = (name) =>
  new RegExp(`(?:-H|--header)\\s+\\$?(['"])\\s*${name}:\\s*(.*?)\\1`, "is").exec(text)?.[2]?.trim();
const cookie = /(?:-b|--cookie)\s+\$?(['"])(.*?)\1/s.exec(text)?.[2] ?? header("cookie") ?? "";
const access = header("x-line-access");
const lct = /(?:^|;\s*)lct=([^;\s'"]+)/.exec(cookie)?.[1];
const hmac = header("x-hmac");
const body = /--data(?:-raw|-binary)?\s+\$?(['"])((?:\\.|(?!\1)[^\\])*)\1/s.exec(text)?.[2];
let chatId;
try {
  chatId = JSON.parse(body.replace(/\\"/g, '"'))[0]; // cURL (cmd) escape \" ในข้อความ
} catch {}
if (!access || !lct || !hmac || !chatId) {
  const missing = Object.entries({ "x-line-access": access, lct, "x-hmac": hmac, chatId })
    .filter(([, v]) => !v)
    .map(([k]) => k);
  console.error(`หาค่าใน cURL ไม่ครบ: ${missing.join(", ")}`);
  process.exit(1);
}
if (chatId.startsWith("U_")) {
  console.warn("⚠ chatId ขึ้นต้น U_ ดูเป็นแชตส่วนตัว (เข้ารหัส E2EE อ่านไม่ได้) — แชตธนาคารมักเป็น Flex message ลองเลือกแชตของธนาคาร");
}

const values = {
  LINE_ACCESS_TOKEN: access,
  LINE_LCT: lct,
  LINE_HMAC: hmac,
  LINE_BANK_CHAT_ID: chatId,
  LINE_ORIGIN: header("origin"),
  LINE_USER_AGENT: header("user-agent"),
  LINE_CHROME_VERSION: header("x-line-chrome-version"),
};

let env = "";
try {
  env = readFileSync(ENV_PATH, "utf8");
} catch {}
const lines = env.split("\n").filter((l) => !/^LINE_[A-Z_]+=/.test(l) && !/^# LINE bridge/.test(l));
while (lines.length && lines[lines.length - 1] === "") lines.pop();
lines.push("", "# LINE bridge (สร้างโดย npm run line-import — token หมดอายุประมาณทุก 7 วัน ให้ import ใหม่)");
for (const [k, v] of Object.entries(values)) if (v) lines.push(`${k}=${v}`);
writeFileSync(ENV_PATH, lines.join("\n") + "\n");

const exp = (() => {
  try {
    return JSON.parse(Buffer.from(access.split(".")[1], "base64url").toString()).exp * 1000;
  } catch {}
})();
console.log("บันทึกลง .env.local แล้ว (chat:", chatId.slice(0, 6) + "…)");
if (exp) console.log("token หมดอายุ:", new Date(exp).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" }));
console.log("ต่อไป: ลบไฟล์", file, "ทิ้ง แล้วรัน  npm run line-bridge");
