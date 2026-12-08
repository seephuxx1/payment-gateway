"use server";

import { redirect } from "next/navigation";
import { ROUTES } from "@/config/constants";
import { createMerchant, findMerchantByEmail, validateRegisterMerchant } from "@/features/merchants";
import { DUMMY_HASH, verifyPassword } from "@/shared/security/password";
import type { ActionState } from "../responses/auth.response";
import { clearMerchantSession, setMerchantSession } from "../services/merchant-session.service";
import { clearFailures, isLocked, recordFailure } from "../services/login-throttle.service";

const FAILED_LOGIN_DELAY_MS = 600;
const BAD_CREDENTIALS = "อีเมลหรือรหัสผ่านไม่ถูกต้อง";

export async function merchantLogin(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") ?? "");
  const throttleKey = `merchant:${email}`;

  if (isLocked(throttleKey)) return { error: "ลองผิดหลายครั้งเกินไป กรุณารอ 10 นาทีแล้วลองใหม่" };

  const merchant = email ? await findMerchantByEmail(email) : undefined;
  const valid = await verifyPassword(password, merchant?.password_hash ?? DUMMY_HASH);

  if (!merchant || !valid) {
    recordFailure(throttleKey);
    await new Promise((resolve) => setTimeout(resolve, FAILED_LOGIN_DELAY_MS));
    return { error: BAD_CREDENTIALS };
  }
  if (merchant.status !== "active") return { error: "บัญชีร้านนี้ถูกระงับ กรุณาติดต่อผู้ดูแลระบบ" };

  clearFailures(throttleKey);
  await setMerchantSession(merchant.id);
  redirect(ROUTES.admin);
}

export async function merchantRegister(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const validation = validateRegisterMerchant({
    name: String(formData.get("name") ?? ""),
    slug: String(formData.get("slug") ?? ""),
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
    confirmPassword: String(formData.get("confirmPassword") ?? ""),
  });
  if (!validation.ok) return { error: validation.error };

  const result = await createMerchant(validation.value);
  if (!result.ok) {
    return { error: result.error === "duplicate_slug" ? "ลิงก์ร้านนี้ถูกใช้แล้ว" : "อีเมลนี้สมัครไว้แล้ว" };
  }

  await setMerchantSession(result.merchant.id);
  redirect(ROUTES.admin);
}

export async function merchantLogout(): Promise<void> {
  await clearMerchantSession();
  redirect(ROUTES.adminLogin);
}
