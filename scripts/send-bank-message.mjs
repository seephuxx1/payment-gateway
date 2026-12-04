#!/usr/bin/env node

import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";

const args = process.argv.slice(2);
const flag = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};
const amount = args.find((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"));
if (!amount || !/^\d+(\.\d{1,2})?$/.test(amount)) {
  console.error(
    "usage: node scripts/send-bank-message.mjs <amount e.g. 10.56> [--url URL] [--mask xxx-x-x1123-x] [--name NAME --bank KTB --tail 1234]",
  );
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

const mask = flag("mask", "xxx-x-x1123-x");
const senderName = flag("name", null);
const formatted = Number(amount).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const body = JSON.stringify({
  eventId: `manual-${Date.now()}`,
  text: `บัญชีหลัก(${mask}) ฝาก/รับเงิน ${formatted} บาท (รับโอนเงิน)`,
  ...(senderName ? { sender: { name: senderName, bank: flag("bank", null), accountMask: flag("tail", null) } } : {}),
});
const signature = createHmac("sha256", secret).update(body).digest("hex");

const res = await fetch(`${url}/api/webhooks/bank`, {
  method: "POST",
  headers: { "content-type": "application/json", "x-signature": signature },
  body,
});
console.log(res.status, await res.text());
