import { isBankCode } from "@/features/banks";
import type { RegisterUserInput } from "@/features/users";
import type { SignupRequest } from "../requests/auth.request";

const USERNAME_PATTERN = /^[a-z0-9_.]{4,20}$/;
const ACCOUNT_NO_PATTERN = /^\d{10,15}$/;
const MAX_NAME_LENGTH = 60;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;

export type SignupValidation =
  { ok: true; value: Omit<RegisterUserInput, "passwordHash">; password: string } | { ok: false; error: string };

export function validateSignup(input: SignupRequest): SignupValidation {
  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  const username = input.username.trim().toLowerCase();
  const accountNo = input.accountNo.replace(/[\s-]/g, "");

  if (!firstName || !lastName || firstName.length > MAX_NAME_LENGTH || lastName.length > MAX_NAME_LENGTH) {
    return { ok: false, error: "กรุณากรอกชื่อและนามสกุล" };
  }
  if (!USERNAME_PATTERN.test(username)) {
    return { ok: false, error: "ชื่อผู้ใช้ต้องยาว 4–20 ตัว ใช้ได้เฉพาะ a-z ตัวเลข _ และ ." };
  }
  if (input.password.length < MIN_PASSWORD_LENGTH || input.password.length > MAX_PASSWORD_LENGTH) {
    return { ok: false, error: "รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร" };
  }
  if (input.password !== input.confirmPassword) return { ok: false, error: "ยืนยันรหัสผ่านไม่ตรงกัน" };
  if (!isBankCode(input.bank)) return { ok: false, error: "กรุณาเลือกธนาคาร" };
  if (!ACCOUNT_NO_PATTERN.test(accountNo)) return { ok: false, error: "เลขที่บัญชีต้องเป็นตัวเลข 10–15 หลัก" };

  return {
    ok: true,
    value: { firstName, lastName, bank: input.bank, accountNo, username },
    password: input.password,
  };
}
