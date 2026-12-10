"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { shopRoutes } from "@/config/constants";
import { getMerchantBySlug } from "@/features/merchants";
import { findUserByUsername, registerUser } from "@/features/users";
import { DUMMY_HASH, hashPassword, verifyPassword } from "@/shared/security/password";
import type { LoginRequest, SignupRequest } from "../requests/auth.request";
import type { AuthFailure } from "../responses/auth.response";
import { canUseCustomerPortal } from "../services/portal-access.service";
import { clearCustomerSession, setCustomerSession } from "../services/customer-session.service";
import { clearFailures, isLocked, recordFailure } from "../services/login-throttle.service";
import { validateSignup } from "../validators/signup.validator";

const BAD_CREDENTIALS = "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง";
const SHOP_UNAVAILABLE = "ร้านนี้ไม่พร้อมให้บริการ";

async function activeShop(slug: string) {
  const merchant = await getMerchantBySlug(slug);
  if (!merchant || merchant.status !== "active") return null;
  return (await canUseCustomerPortal(merchant.slug)) ? merchant : null;
}

export async function customerLogin(input: LoginRequest): Promise<AuthFailure> {
  const merchant = await activeShop(input.slug);
  if (!merchant) return { ok: false, error: SHOP_UNAVAILABLE };

  const username = input.username.trim().toLowerCase();
  const throttleKey = `${merchant.id}:${username}`;

  if (isLocked(throttleKey)) {
    return { ok: false, error: "ลองผิดหลายครั้งเกินไป กรุณารอ 10 นาทีแล้วลองใหม่" };
  }

  const user = username ? await findUserByUsername(merchant.id, username) : undefined;
  const valid = await verifyPassword(input.password, user?.password_hash ?? DUMMY_HASH);

  if (!user || !valid) {
    recordFailure(throttleKey);
    return { ok: false, error: BAD_CREDENTIALS };
  }

  clearFailures(throttleKey);
  await setCustomerSession(user.id);
  const wallet = shopRoutes(merchant.slug).wallet;
  revalidatePath(wallet);
  redirect(wallet);
}

export async function customerSignup(input: SignupRequest): Promise<AuthFailure> {
  const merchant = await activeShop(input.slug);
  if (!merchant) return { ok: false, error: SHOP_UNAVAILABLE };

  const validation = validateSignup(input);
  if (!validation.ok) return { ok: false, error: validation.error };

  const result = await registerUser(merchant.id, {
    ...validation.value,
    passwordHash: await hashPassword(validation.password),
  });
  if (!result.ok) {
    return {
      ok: false,
      error: result.error === "duplicate_username" ? "ชื่อผู้ใช้นี้ถูกใช้แล้ว" : "บัญชีธนาคารนี้เคยสมัครไว้แล้ว",
    };
  }

  await setCustomerSession(result.user.id);
  const wallet = shopRoutes(merchant.slug).wallet;
  revalidatePath(wallet);
  redirect(wallet);
}

export async function customerLogout(slug: string): Promise<void> {
  await clearCustomerSession();
  revalidatePath(shopRoutes(slug).wallet);
  redirect(shopRoutes(slug).login);
}
