"use server";

import { revalidatePath } from "next/cache";
import { ROUTES } from "@/config/constants";
import { recordAudit } from "@/features/audit";
import type { ActionState } from "@/features/auth/responses/auth.response";
import { requireAccess } from "@/features/auth/services/merchant-session.service";
import { getReceiverById } from "@/features/receivers/services/receiver.service";
import type { SaveLineCurlRequest } from "../requests/save-line-curl.request";
import { parseLineCurl, tokenExpiry } from "../services/line-curl-parser.service";
import { rescanReceiver } from "../services/line-poller.service";
import { clearLineSession, saveLineSession } from "../services/line-session.service";

const MAX_CURL_LENGTH = 20_000;

export async function saveLineCurl(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const access = await requireAccess("settings.manage");
  const receiverId = Number(formData.get("receiverId"));
  const receiver = Number.isInteger(receiverId) ? await getReceiverById(access.merchant.id, receiverId) : null;
  if (!receiver) return { error: "ไม่พบบัญชีรับเงินนี้" };

  const request: SaveLineCurlRequest = { curl: String(formData.get("curl") ?? "").trim() };
  const text = request.curl;
  if (!text) return { error: "กรุณาวาง cURL ที่ก๊อปมาจากแชตธนาคาร" };
  if (text.length > MAX_CURL_LENGTH) return { error: "ข้อความยาวผิดปกติ — ตรวจสอบว่าก๊อปเฉพาะ request เดียว" };

  const parsed = parseLineCurl(text);
  if ("error" in parsed) return { error: parsed.error };

  const expiry = tokenExpiry(parsed.session.accessToken);
  if (expiry && expiry < Date.now()) return { error: "token ใน cURL นี้หมดอายุแล้ว — ก๊อปใหม่อีกครั้ง" };

  await saveLineSession(access.merchant.id, receiver.id, parsed.session);
  await recordAudit({
    merchantId: access.merchant.id,
    actor: access.actor,
    action: "line.connected",
    summary: `เชื่อมต่อ Payment ให้บัญชี ${receiver.label}`,
    targetType: "receiver",
    targetId: receiver.id,
  });
  revalidatePath(ROUTES.adminAccounts);
  return { ok: true };
}

export async function disconnectLine(receiverId: number): Promise<void> {
  const access = await requireAccess("settings.manage");
  await clearLineSession(access.merchant.id, receiverId);
  await recordAudit({
    merchantId: access.merchant.id,
    actor: access.actor,
    action: "line.disconnected",
    summary: `ยกเลิกการเชื่อมต่อของบัญชี #${receiverId}`,
    targetType: "receiver",
    targetId: receiverId,
  });
  revalidatePath(ROUTES.adminAccounts);
}

export interface RescanResult {
  ok: boolean;
  message: string;
}

const RESCAN_HOURS = [1, 6, 24, 72];

/** Re-reads recent bank messages and credits anything that was missed. Already-credited messages are skipped. */
export async function rescanReceiverAction(receiverId: number, hours: number): Promise<RescanResult> {
  const access = await requireAccess("settings.manage");
  const receiver = await getReceiverById(access.merchant.id, receiverId);
  if (!receiver) return { ok: false, message: "ไม่พบบัญชีรับเงินนี้" };
  const range = RESCAN_HOURS.includes(hours) ? hours : 1;

  const result = await rescanReceiver({ merchantId: access.merchant.id, receiverId }, range);
  if (!result.ok) return { ok: false, message: result.error };

  const { scanned, credited, alreadyRecorded, needsReview } = result.summary;
  await recordAudit({
    merchantId: access.merchant.id,
    actor: access.actor,
    action: "line.rescan",
    summary: `ตรวจย้อนหลัง ${range} ชม. บัญชี ${receiver.label}: พบ ${scanned} รายการ เติมให้ใหม่ ${credited} รอตรวจสอบ ${needsReview}`,
  });
  revalidatePath(ROUTES.adminAccounts);
  revalidatePath(ROUTES.admin);
  if (scanned === 0) return { ok: true, message: `ไม่พบรายการเงินเข้าใน ${range} ชั่วโมงล่าสุดของแชต` };
  return {
    ok: true,
    message: `ตรวจ ${scanned} รายการ: เติมเครดิตให้เพิ่ม ${credited} · เคยบันทึกแล้ว ${alreadyRecorded} · รอตรวจสอบ ${needsReview}`,
  };
}
