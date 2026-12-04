import { query } from "./db";

/** session ของ LINE ที่ได้จาก "Copy as cURL" ของ request getRecentMessagesV2 */
export type LineSession = {
  accessToken: string;
  lct: string;
  hmac: string;
  chatId: string;
  /** body ตอน capture แบบเดิมเป๊ะ — x-hmac คำนวณจาก body จึงห้ามสร้างใหม่ */
  body: string;
  origin?: string;
  userAgent?: string;
  chromeVersion?: string;
};

export type LineStatus = {
  state: "ok" | "auth_error" | "error";
  message?: string;
  lastPollAt: number;
  /** เวลาที่ข้อความเงินเข้าล่าสุดถูกส่งเข้าระบบ */
  lastDepositAt?: number;
};

const SESSION_KEY = "line_session";
const STATUS_KEY = "line_status";

/** ตัด escape ของ cURL (cmd) และเครื่องหมายคำพูดให้เหลือค่าจริง */
export function parseLineCurl(input: string): { session: LineSession } | { error: string } {
  const text = input.replace(/\\\r?\n/g, " ").replace(/\^\r?\n/g, " ");

  const url = /(https:\/\/[^\s'"]*getRecentMessagesV2[^\s'"]*)/.exec(text)?.[1];
  if (!url) {
    return {
      error: "ไม่พบ getRecentMessagesV2 ใน cURL — ต้องเลือก request ชื่อนี้ในแท็บ Network",
    };
  }

  const header = (name: string) =>
    new RegExp(`(?:-H|--header)\\s+\\$?(['"])\\s*${name}:\\s*([\\s\\S]*?)\\1`, "i").exec(text)?.[2]?.trim();
  const cookie = /(?:-b|--cookie)\s+\$?(['"])([\s\S]*?)\1/.exec(text)?.[2] ?? header("cookie") ?? "";
  const accessToken = header("x-line-access");
  const lct = /(?:^|;\s*)lct=([^;\s'"]+)/.exec(cookie)?.[1];
  const hmac = header("x-hmac");
  const body = /--data(?:-raw|-binary)?\s+\$?(['"])((?:\\[\s\S]|(?!\1)[^\\])*)\1/.exec(text)?.[2]?.replace(/\\"/g, '"');

  let chatId: string | undefined;
  try {
    chatId = JSON.parse(body ?? "")[0];
  } catch {}

  const missing = Object.entries({
    "x-line-access": accessToken,
    lct,
    "x-hmac": hmac,
    chatId,
  })
    .filter(([, v]) => !v)
    .map(([k]) => k);
  if (missing.length) return { error: `หาค่าใน cURL ไม่ครบ: ${missing.join(", ")}` };
  return {
    session: {
      accessToken: accessToken!,
      lct: lct!,
      hmac: hmac!,
      chatId: chatId!,
      body: body!,
      origin: header("origin"),
      userAgent: header("user-agent"),
      chromeVersion: header("x-line-chrome-version"),
    },
  };
}

/** วันหมดอายุของ token (ms) จาก JWT; null ถ้าอ่านไม่ได้ */
export function tokenExpiry(accessToken: string): number | null {
  try {
    const payload = JSON.parse(Buffer.from(accessToken.split(".")[1], "base64url").toString());
    return typeof payload.exp === "number" ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

async function readSetting<T>(key: string): Promise<T | null> {
  const { rows } = await query<{ value: string }>("SELECT value FROM settings WHERE key = $1", [key]);
  if (!rows[0]) return null;
  try {
    return JSON.parse(rows[0].value) as T;
  } catch {
    return null;
  }
}

async function writeSetting(key: string, value: unknown): Promise<void> {
  await query(
    `INSERT INTO settings (key, value) VALUES ($1, $2)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
    [key, JSON.stringify(value)],
  );
}

export const getLineSession = () => readSetting<LineSession>(SESSION_KEY);
export const saveLineSession = (s: LineSession) => writeSetting(SESSION_KEY, s);
export const getLineStatus = () => readSetting<LineStatus>(STATUS_KEY);
export const saveLineStatus = (s: LineStatus) => writeSetting(STATUS_KEY, s);

export async function clearLineSession(): Promise<void> {
  await query("DELETE FROM settings WHERE key = ANY($1)", [[SESSION_KEY, STATUS_KEY]]);
}
