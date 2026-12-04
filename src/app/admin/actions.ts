"use server";

import { redirect } from "next/navigation";
import { isBankCode } from "@/lib/banks";
import { clearLineSession, parseLineCurl, saveLineSession, saveLineStatus, tokenExpiry } from "@/lib/line-session";
import { saveReceiver } from "@/lib/services";
import { checkAdminPassword, clearAdminSession, requireAdmin, setAdminSession } from "@/lib/session";

export type FormState = { ok?: boolean; error?: string } | null;

export async function login(_prev: FormState, formData: FormData): Promise<FormState> {
  const password = String(formData.get("password") ?? "");
  if (!checkAdminPassword(password)) {
    // หน่วงเล็กน้อยกัน brute force แบบรัวๆ
    await new Promise((r) => setTimeout(r, 600));
    return { error: "รหัสผ่านไม่ถูกต้อง" };
  }
  await setAdminSession();
  redirect("/admin");
}

export async function logout(): Promise<void> {
  await clearAdminSession();
  redirect("/admin/login");
}

export async function saveReceiverSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();

  const bank = String(formData.get("bank") ?? "");
  const accountNo = String(formData.get("accountNo") ?? "").replace(/[\s-]/g, "");
  const accountName = String(formData.get("accountName") ?? "").trim();

  if (!isBankCode(bank)) return { error: "กรุณาเลือกธนาคาร" };
  if (!/^\d{10,15}$/.test(accountNo)) {
    return { error: "เลขที่บัญชีต้องเป็นตัวเลข 10–15 หลัก" };
  }
  if (!accountName || accountName.length > 100) {
    return { error: "กรุณากรอกชื่อบัญชี (ไม่เกิน 100 ตัวอักษร)" };
  }

  await saveReceiver({ bank, accountNo, accountName });
  return { ok: true };
}

export async function saveLineCurl(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();

  const text = String(formData.get("curl") ?? "").trim();
  if (!text) return { error: "กรุณาวาง cURL ที่ก๊อปมาจาก LINE" };
  if (text.length > 20_000) return { error: "ข้อความยาวผิดปกติ — ตรวจสอบว่าก๊อปเฉพาะ request เดียว" };

  const parsed = parseLineCurl(text);
  if ("error" in parsed) return { error: parsed.error };

  const exp = tokenExpiry(parsed.session.accessToken);
  if (exp && exp < Date.now()) return { error: "token ใน cURL นี้หมดอายุแล้ว — ก๊อปใหม่จาก LINE" };

  await saveLineSession(parsed.session);
  // ล้างสถานะเก่า ตัวอ่านจะเขียนสถานะใหม่ภายในไม่กี่วินาที
  await saveLineStatus({
    state: "ok",
    message: "รอการตรวจสอบครั้งแรก",
    lastPollAt: 0,
  });
  return { ok: true };
}

export async function disconnectLine(): Promise<void> {
  await requireAdmin();
  await clearLineSession();
}
