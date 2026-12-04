import type { LineCurlParseResult } from "../models/line.model";

const GATEWAY_URL_PATTERN = /(https:\/\/[^\s'"]*getRecentMessagesV2[^\s'"]*)/;
const LCT_PATTERN = /(?:^|;\s*)lct=([^;\s'"]+)/;
const COOKIE_PATTERN = /(?:-b|--cookie)\s+\$?(['"])([\s\S]*?)\1/;
const BODY_PATTERN = /--data(?:-raw|-binary)?\s+\$?(['"])((?:\\[\s\S]|(?!\1)[^\\])*)\1/;

function headerValue(text: string, name: string): string | undefined {
  return new RegExp(`(?:-H|--header)\\s+\\$?(['"])\\s*${name}:\\s*([\\s\\S]*?)\\1`, "i").exec(text)?.[2]?.trim();
}

export function parseLineCurl(input: string): LineCurlParseResult {
  const text = input.replace(/\\\r?\n/g, " ").replace(/\^\r?\n/g, " ");

  if (!GATEWAY_URL_PATTERN.test(text)) {
    return { error: "ไม่พบ getRecentMessagesV2 ใน cURL — ต้องเลือก request ชื่อนี้ในแท็บ Network" };
  }

  const cookie = COOKIE_PATTERN.exec(text)?.[2] ?? headerValue(text, "cookie") ?? "";
  const accessToken = headerValue(text, "x-line-access");
  const lct = LCT_PATTERN.exec(cookie)?.[1];
  const hmac = headerValue(text, "x-hmac");
  const body = BODY_PATTERN.exec(text)?.[2]?.replace(/\\"/g, '"');

  let chatId: string | undefined;
  try {
    chatId = JSON.parse(body ?? "")[0];
  } catch {
    chatId = undefined;
  }

  const missing = Object.entries({ "x-line-access": accessToken, lct, "x-hmac": hmac, chatId })
    .filter(([, value]) => !value)
    .map(([name]) => name);
  if (missing.length) return { error: `หาค่าใน cURL ไม่ครบ: ${missing.join(", ")}` };

  return {
    session: {
      accessToken: accessToken!,
      lct: lct!,
      hmac: hmac!,
      chatId: chatId!,
      body: body!,
      origin: headerValue(text, "origin"),
      userAgent: headerValue(text, "user-agent"),
      chromeVersion: headerValue(text, "x-line-chrome-version"),
    },
  };
}

export function tokenExpiry(accessToken: string): number | null {
  try {
    const payload = JSON.parse(Buffer.from(accessToken.split(".")[1], "base64url").toString());
    return typeof payload.exp === "number" ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}
