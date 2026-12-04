"use server";

import { requireAdmin } from "@/features/auth/services/admin-session.service";
import type { ActionState } from "@/features/auth/responses/auth.response";
import type { SaveLineCurlRequest } from "../requests/save-line-curl.request";
import { parseLineCurl, tokenExpiry } from "../services/line-curl-parser.service";
import { clearLineSession, saveLineSession, saveLineStatus } from "../services/line-session.service";

const MAX_CURL_LENGTH = 20_000;

export async function saveLineCurl(_previous: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();

  const request: SaveLineCurlRequest = { curl: String(formData.get("curl") ?? "").trim() };
  const text = request.curl;
  if (!text) return { error: "กรุณาวาง cURL ที่ก๊อปมาจาก LINE" };
  if (text.length > MAX_CURL_LENGTH) return { error: "ข้อความยาวผิดปกติ — ตรวจสอบว่าก๊อปเฉพาะ request เดียว" };

  const parsed = parseLineCurl(text);
  if ("error" in parsed) return { error: parsed.error };

  const expiry = tokenExpiry(parsed.session.accessToken);
  if (expiry && expiry < Date.now()) return { error: "token ใน cURL นี้หมดอายุแล้ว — ก๊อปใหม่จาก LINE" };

  await saveLineSession(parsed.session);
  await saveLineStatus({ state: "ok", message: "รอการตรวจสอบครั้งแรก", lastPollAt: 0 });
  return { ok: true };
}

export async function disconnectLine(): Promise<void> {
  await requireAdmin();
  await clearLineSession();
}
