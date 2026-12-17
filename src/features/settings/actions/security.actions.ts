"use server";

import QRCode from "qrcode";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { ROUTES } from "@/config/constants";
import { recordAudit } from "@/features/audit";
import type { ActionState } from "@/features/auth/responses/auth.response";
import { requireAccess } from "@/features/auth/services/merchant-session.service";
import {
  beginEnrollment,
  clearTwoFactor,
  confirmEnrollment,
  regenerateRecoveryCodes,
  verifySecondFactor,
} from "@/features/auth/services/two-factor.service";
import { updateAdminIps } from "@/features/merchants/services/merchant.service";
import { clientIp, ipAllowed, parseIpRules } from "@/shared/security/client-ip";
import { otpauthUri } from "@/shared/security/totp";

const ISSUER = "Payment Gateway";

export type TwoFactorStart = { ok: true; secret: string; qr: string } | { ok: false; error: string };

export async function beginTwoFactorAction(): Promise<TwoFactorStart> {
  const access = await requireAccess();
  const began = await beginEnrollment(access.member.id);
  if (!began.ok) return { ok: false, error: "บัญชีนี้เปิดใช้ 2FA อยู่แล้ว" };
  const uri = otpauthUri(began.secret, access.member.email, `${ISSUER} (${access.merchant.name})`);
  const svg = await QRCode.toString(uri, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
  return { ok: true, secret: began.secret, qr: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}` };
}

export type TwoFactorConfirm = { ok: true; recoveryCodes: string[] } | { ok: false; error: string };

export async function confirmTwoFactorAction(code: string): Promise<TwoFactorConfirm> {
  const access = await requireAccess();
  const result = await confirmEnrollment(access.member.id, code);
  if (!result.ok) {
    return {
      ok: false,
      error: result.error === "bad_code" ? "รหัสไม่ถูกต้อง ลองรหัสใหม่จากแอป" : "ยังไม่ได้เริ่มตั้งค่า กรุณาเริ่มใหม่",
    };
  }
  await recordAudit({
    merchantId: access.merchant.id,
    actor: access.actor,
    action: "auth.2fa_enabled",
    summary: `${access.member.name} เปิดใช้การยืนยันตัวตน 2 ขั้น`,
  });
  revalidatePath(ROUTES.adminSettings);
  return result;
}

export async function disableTwoFactorAction(code: string): Promise<{ ok: boolean; error?: string }> {
  const access = await requireAccess();
  if (!(await verifySecondFactor(access.member.id, code))) return { ok: false, error: "รหัสไม่ถูกต้อง" };
  await clearTwoFactor(access.member.id, access.merchant.id);
  await recordAudit({
    merchantId: access.merchant.id,
    actor: access.actor,
    action: "auth.2fa_disabled",
    summary: `${access.member.name} ปิดการยืนยันตัวตน 2 ขั้น`,
  });
  revalidatePath(ROUTES.adminSettings);
  return { ok: true };
}

export async function regenerateRecoveryAction(
  code: string,
): Promise<{ ok: true; recoveryCodes: string[] } | { ok: false; error: string }> {
  const access = await requireAccess();
  if (!(await verifySecondFactor(access.member.id, code))) return { ok: false, error: "รหัสไม่ถูกต้อง" };
  const recoveryCodes = await regenerateRecoveryCodes(access.member.id);
  await recordAudit({
    merchantId: access.merchant.id,
    actor: access.actor,
    action: "auth.2fa_recovery_regenerated",
    summary: `${access.member.name} สร้างรหัสกู้คืน 2FA ชุดใหม่`,
  });
  revalidatePath(ROUTES.adminSettings);
  return { ok: true, recoveryCodes };
}

export async function updateAdminIpsAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const access = await requireAccess("settings.manage");
  const parsed = parseIpRules(String(formData.get("ips") ?? ""));
  if (!parsed.ok) return { error: parsed.error };

  const current = clientIp(await headers());
  if (parsed.rules.length > 0 && !ipAllowed(current, parsed.rules)) {
    return {
      error: `ไอพีที่คุณใช้อยู่ตอนนี้ (${current ?? "ไม่ทราบ"}) ต้องอยู่ในรายการด้วย ไม่เช่นนั้นคุณจะเข้าหลังบ้านไม่ได้หลังบันทึก`,
    };
  }
  await updateAdminIps(access.merchant.id, parsed.rules);
  await recordAudit({
    merchantId: access.merchant.id,
    actor: access.actor,
    action: "settings.admin_ips",
    summary: parsed.rules.length === 0 ? "ยกเลิกการจำกัดไอพีเข้าหลังบ้าน" : `จำกัดไอพีเข้าหลังบ้าน: ${parsed.rules.join(", ")}`,
  });
  revalidatePath(ROUTES.adminSettings);
  return { ok: true };
}
