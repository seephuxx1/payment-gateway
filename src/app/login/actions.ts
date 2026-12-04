"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { setCustomerSession } from "@/lib/customer-session";
import { clearFailures, isLocked, recordFailure } from "@/lib/login-throttle";
import { DUMMY_HASH, verifyPassword } from "@/lib/password";
import { findUserByUsername } from "@/lib/services";

const BAD = "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง";

export async function login(input: { username: string; password: string }): Promise<{ ok: false; error: string }> {
  const username = input.username.trim().toLowerCase();

  if (isLocked(username)) {
    return { ok: false, error: "ลองผิดหลายครั้งเกินไป กรุณารอ 10 นาทีแล้วลองใหม่" };
  }

  const user = username ? await findUserByUsername(username) : undefined;
  // ไม่พบ user ก็ยัง verify กับ hash หลอก เพื่อให้เวลาตอบใกล้เคียงกัน
  const valid = await verifyPassword(input.password, user?.password_hash ?? DUMMY_HASH);

  if (!user || !valid) {
    recordFailure(username);
    return { ok: false, error: BAD };
  }

  clearFailures(username);
  await setCustomerSession(user.id);
  // ล้างแคชหน้ากระเป๋าเงินที่เบราว์เซอร์เคยเก็บไว้ (ไม่งั้นอาจเห็นเครดิตเก่าของครั้งก่อน)
  revalidatePath("/wallet");
  redirect("/wallet");
}
