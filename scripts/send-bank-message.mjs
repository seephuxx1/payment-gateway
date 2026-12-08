#!/usr/bin/env node

import { createHmac } from "node:crypto";

const args = process.argv.slice(2);
const flag = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};
const amount = args.find((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"));
if (!amount || !/^\d+(\.\d{1,2})?$/.test(amount)) {
  console.error(
    "usage: GATEWAY_API_KEY=... GATEWAY_WEBHOOK_SECRET=... node scripts/send-bank-message.mjs <amount e.g. 10.56> " +
      "[--url URL] [--mask xxx-x-x1123-x] [--name NAME --bank KTB --tail 1234]",
  );
  process.exit(1);
}

const apiKey = process.env.GATEWAY_API_KEY;
const secret = process.env.GATEWAY_WEBHOOK_SECRET;
if (!apiKey || !secret) {
  console.error("ต้องตั้ง GATEWAY_API_KEY (หน้า API Key) และ GATEWAY_WEBHOOK_SECRET (Webhook secret) ของร้านก่อน");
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
  headers: {
    "content-type": "application/json",
    authorization: `Bearer ${apiKey}`,
    "x-signature": signature,
  },
  body,
});
console.log(res.status, await res.text());
