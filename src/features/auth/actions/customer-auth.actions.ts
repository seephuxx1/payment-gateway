"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ROUTES } from "@/config/constants";
import { registerUser, findUserByUsername } from "@/features/users";
import { DUMMY_HASH, hashPassword, verifyPassword } from "@/shared/security/password";
import type { LoginRequest, SignupRequest } from "../requests/auth.request";
import type { AuthFailure } from "../responses/auth.response";
import { clearCustomerSession, setCustomerSession } from "../services/customer-session.service";
import { clearFailures, isLocked, recordFailure } from "../services/login-throttle.service";
import { validateSignup } from "../validators/signup.validator";

const BAD_CREDENTIALS = "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง";

export async function customerLogin(input: LoginRequest): Promise<AuthFailure> {
  const username = input.username.trim().toLowerCase();

  if (isLocked(username)) {
    return { ok: false, error: "ลองผิดหลายครั้งเกินไป กรุณารอ 10 นาทีแล้วลองใหม่" };
  }

  const user = username ? await findUserByUsername(username) : undefined;
  const valid = await verifyPassword(input.password, user?.password_hash ?? DUMMY_HASH);

  if (!user || !valid) {
    recordFailure(username);
    return { ok: false, error: BAD_CREDENTIALS };
  }

  clearFailures(username);
  await setCustomerSession(user.id);
  revalidatePath(ROUTES.wallet);
  redirect(ROUTES.wallet);
}

export async function customerSignup(input: SignupRequest): Promise<AuthFailure> {
  const validation = validateSignup(input);
  if (!validation.ok) return { ok: false, error: validation.error };

  const result = await registerUser({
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
  revalidatePath(ROUTES.wallet);
  redirect(ROUTES.wallet);
}

export async function customerLogout(): Promise<void> {
  await clearCustomerSession();
  revalidatePath(ROUTES.wallet);
  redirect(ROUTES.login);
}
