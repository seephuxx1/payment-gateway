"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ROUTES } from "@/config/constants";
import { recordAudit } from "@/features/audit";
import { getMerchant } from "@/features/merchants";
import { findMemberByEmail, getMemberWithRole, touchLogin } from "@/features/team/services/member.service";
import { clientIp, ipAllowed } from "@/shared/security/client-ip";
import { DUMMY_HASH, verifyPassword } from "@/shared/security/password";
import type { ActionState } from "../responses/auth.response";
import { clearFailures, isLocked, recordFailure } from "../services/login-throttle.service";
import { clearMerchantSession, getAccess, setMerchantSession } from "../services/merchant-session.service";
import {
  clearPendingLogin,
  readPendingLogin,
  setPendingLogin,
  verifySecondFactor,
} from "../services/two-factor.service";

const FAILED_LOGIN_DELAY_MS = 600;
const BAD_CREDENTIALS = "อีเมลหรือรหัสผ่านไม่ถูกต้อง";

export async function merchantLogin(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") ?? "");
  const throttleKey = `merchant:${email}`;

  if (isLocked(throttleKey)) return { error: "ลองผิดหลายครั้งเกินไป กรุณารอ 10 นาทีแล้วลองใหม่" };

  const member = email ? await findMemberByEmail(email) : undefined;
  const valid = await verifyPassword(password, member?.password_hash ?? DUMMY_HASH);

  if (!member || !valid) {
    recordFailure(throttleKey);
    await new Promise((resolve) => setTimeout(resolve, FAILED_LOGIN_DELAY_MS));
    return { error: BAD_CREDENTIALS };
  }
  if (member.status !== "active") return { error: "บัญชีนี้ถูกปิดใช้งาน กรุณาติดต่อเจ้าของร้าน" };

  const merchant = await getMerchant(member.merchant_id);
  if (!merchant || merchant.status === "suspended") return { error: "บัญชีร้านนี้ถูกระงับ กรุณาติดต่อผู้ดูแลระบบ" };
  if (merchant.status === "rejected") return { error: "คำขอเปิดร้านนี้ไม่ได้รับอนุมัติ" };

  const ip = clientIp(await headers());
  if (merchant.admin_allowed_ips?.length && !ipAllowed(ip, merchant.admin_allowed_ips)) {
    await recordAudit({
      merchantId: merchant.id,
      actor: { type: "member", id: member.id, name: member.name },
      action: "auth.login_blocked",
      summary: `${member.name} เข้าสู่ระบบจากไอพีที่ไม่อนุญาต (${ip ?? "ไม่ทราบ"})`,
    });
    return { error: `ไอพีนี้ (${ip ?? "ไม่ทราบ"}) ไม่ได้รับอนุญาตให้เข้าหลังบ้านของร้านนี้` };
  }

  clearFailures(throttleKey);
  if (member.totp_enabled_at) {
    await setPendingLogin(member.id);
    return { step: "code" };
  }
  return completeLogin(member.id, member.name, merchant.id);
}

async function completeLogin(memberId: number, name: string, merchantId: number): Promise<never> {
  await clearPendingLogin();
  await setMerchantSession(memberId);
  await touchLogin(memberId);
  await recordAudit({
    merchantId,
    actor: { type: "member", id: memberId, name },
    action: "auth.login",
    summary: `${name} เข้าสู่ระบบ`,
  });
  redirect(ROUTES.admin);
}

/** Second step of a sign-in: the code from the authenticator app, or a recovery code. */
export async function merchantVerifyCode(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const memberId = await readPendingLogin();
  if (memberId === null) return { error: "หมดเวลายืนยัน กรุณากรอกอีเมลและรหัสผ่านใหม่" };
  const throttleKey = `2fa:${memberId}`;
  if (isLocked(throttleKey)) return { error: "ลองผิดหลายครั้งเกินไป กรุณารอ 10 นาทีแล้วลองใหม่" };

  const member = await getMemberWithRole(memberId);
  const merchant = member ? await getMerchant(member.merchant_id) : undefined;
  if (!member || !merchant || member.status !== "active") return { error: "ไม่สามารถเข้าสู่ระบบได้" };

  const ip = clientIp(await headers());
  if (merchant.admin_allowed_ips?.length && !ipAllowed(ip, merchant.admin_allowed_ips)) {
    return { error: `ไอพีนี้ (${ip ?? "ไม่ทราบ"}) ไม่ได้รับอนุญาตให้เข้าหลังบ้านของร้านนี้` };
  }

  if (!(await verifySecondFactor(memberId, String(formData.get("code") ?? "")))) {
    recordFailure(throttleKey);
    await new Promise((resolve) => setTimeout(resolve, FAILED_LOGIN_DELAY_MS));
    return { error: "รหัสไม่ถูกต้อง ลองรหัสใหม่จากแอป หรือใช้รหัสกู้คืน", step: "code" };
  }
  clearFailures(throttleKey);
  return completeLogin(member.id, member.name, merchant.id);
}

export async function merchantLogout(): Promise<void> {
  const access = await getAccess({ allowPending: true });
  if (access) {
    await recordAudit({
      merchantId: access.merchant.id,
      actor: access.actor,
      action: "auth.logout",
      summary: `${access.member.name} ออกจากระบบ`,
    });
  }
  await clearMerchantSession();
  redirect(ROUTES.adminLogin);
}
