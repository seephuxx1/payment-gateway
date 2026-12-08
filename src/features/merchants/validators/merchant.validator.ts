import type { ChangePasswordRequest, RegisterMerchantRequest } from "../requests/merchant.request";

const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_NAME_LENGTH = 60;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;

export type Validation<T> = { ok: true; value: T } | { ok: false; error: string };

export function validateShopName(value: string): Validation<string> {
  const name = value.trim();
  if (!name || name.length > MAX_NAME_LENGTH) return { ok: false, error: "กรุณากรอกชื่อร้าน (ไม่เกิน 60 ตัวอักษร)" };
  return { ok: true, value: name };
}

export function validatePassword(password: string, confirm: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
    return "รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร";
  }
  if (password !== confirm) return "ยืนยันรหัสผ่านไม่ตรงกัน";
  return null;
}

export function validateRegisterMerchant(
  input: RegisterMerchantRequest,
): Validation<{ name: string; slug: string; email: string; password: string }> {
  const name = validateShopName(input.name);
  if (!name.ok) return name;

  const slug = input.slug.trim().toLowerCase();
  if (!SLUG_PATTERN.test(slug)) {
    return { ok: false, error: "ลิงก์ร้านต้องยาว 3–30 ตัว ใช้ได้เฉพาะ a-z ตัวเลข และ - (ไม่ขึ้นต้นหรือลงท้ายด้วย -)" };
  }

  const email = input.email.trim().toLowerCase();
  if (!EMAIL_PATTERN.test(email) || email.length > 120) return { ok: false, error: "อีเมลไม่ถูกต้อง" };

  const passwordError = validatePassword(input.password, input.confirmPassword);
  if (passwordError) return { ok: false, error: passwordError };

  return { ok: true, value: { name: name.value, slug, email, password: input.password } };
}

export function validateChangePassword(input: ChangePasswordRequest): string | null {
  if (!input.currentPassword) return "กรุณากรอกรหัสผ่านปัจจุบัน";
  return validatePassword(input.newPassword, input.confirmPassword);
}
