"use server";

import { redirect } from "next/navigation";
import { MERCHANT_SIGNUP_OPEN, ROUTES } from "@/config/constants";
import { recordAudit } from "@/features/audit";
import { createMerchant, getMerchant, validateRegisterMerchant } from "@/features/merchants";
import { findMemberByEmail, touchLogin } from "@/features/team/services/member.service";
import { DUMMY_HASH, verifyPassword } from "@/shared/security/password";
import type { ActionState } from "../responses/auth.response";
import { clearFailures, isLocked, recordFailure } from "../services/login-throttle.service";
import { clearMerchantSession, getAccess, setMerchantSession } from "../services/merchant-session.service";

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

  clearFailures(throttleKey);
  await setMerchantSession(member.id);
  await touchLogin(member.id);
  await recordAudit({
    merchantId: merchant.id,
    actor: { type: "member", id: member.id, name: member.name },
    action: "auth.login",
    summary: `${member.name} เข้าสู่ระบบ`,
  });
  redirect(ROUTES.admin);
}

export async function merchantRegister(_previous: ActionState, formData: FormData): Promise<ActionState> {
  if (!MERCHANT_SIGNUP_OPEN) return { error: "ขณะนี้ยังไม่เปิดให้สมัครร้านค้า" };
  const validation = validateRegisterMerchant({
    name: String(formData.get("name") ?? ""),
    slug: String(formData.get("slug") ?? ""),
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
    confirmPassword: String(formData.get("confirmPassword") ?? ""),
  });
  if (!validation.ok) return { error: validation.error };

  const result = await createMerchant(validation.value);
  if (!result.ok || result.memberId === undefined) {
    return {
      error: !result.ok && result.error === "duplicate_slug" ? "ลิงก์ร้านนี้ถูกใช้แล้ว" : "อีเมลนี้สมัครไว้แล้ว",
    };
  }

  await setMerchantSession(result.memberId);
  await recordAudit({
    merchantId: result.merchant.id,
    actor: { type: "member", id: result.memberId, name: validation.value.name },
    action: "merchant.created",
    summary: `สร้างร้าน ${validation.value.name}`,
  });
  redirect(ROUTES.admin);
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
