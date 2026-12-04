"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isBankCode } from "@/lib/banks";
import { setCustomerSession } from "@/lib/customer-session";
import { hashPassword } from "@/lib/password";
import { registerUser } from "@/lib/services";

/** สมัครสมาชิกจริง: บันทึกลง DB (รหัสผ่านเก็บเป็น hash) แล้วตั้ง session ก่อนพาไปกระเป๋าเงิน */
export async function signup(input: {
  firstName: string;
  lastName: string;
  username: string;
  password: string;
  confirmPassword: string;
  bank: string;
  accountNo: string;
}): Promise<{ ok: false; error: string }> {
  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  const username = input.username.trim().toLowerCase();
  const accountNo = input.accountNo.replace(/[\s-]/g, "");

  if (!firstName || !lastName || firstName.length > 60 || lastName.length > 60) {
    return { ok: false, error: "กรุณากรอกชื่อและนามสกุล" };
  }
  if (!/^[a-z0-9_.]{4,20}$/.test(username)) {
    return {
      ok: false,
      error: "ชื่อผู้ใช้ต้องยาว 4–20 ตัว ใช้ได้เฉพาะ a-z ตัวเลข _ และ .",
    };
  }
  if (input.password.length < 8 || input.password.length > 128) {
    return { ok: false, error: "รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร" };
  }
  if (input.password !== input.confirmPassword) {
    return { ok: false, error: "ยืนยันรหัสผ่านไม่ตรงกัน" };
  }
  if (!isBankCode(input.bank)) return { ok: false, error: "กรุณาเลือกธนาคาร" };
  if (!/^\d{10,15}$/.test(accountNo)) {
    return { ok: false, error: "เลขที่บัญชีต้องเป็นตัวเลข 10–15 หลัก" };
  }

  const r = await registerUser({
    firstName,
    lastName,
    bank: input.bank,
    accountNo,
    username,
    passwordHash: await hashPassword(input.password),
  });
  if (!r.ok) {
    return {
      ok: false,
      error: r.error === "duplicate_username" ? "ชื่อผู้ใช้นี้ถูกใช้แล้ว" : "บัญชีธนาคารนี้เคยสมัครไว้แล้ว",
    };
  }

  await setCustomerSession(r.user.id);
  revalidatePath("/wallet");
  redirect("/wallet");
}
