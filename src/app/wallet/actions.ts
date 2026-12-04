"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { clearCustomerSession, requireCustomerId } from "@/lib/customer-session";
import { formatSatang } from "@/lib/money";
import {
  createDeposit,
  getDeposit,
  getReceiver,
  getUser,
  MAX_DEPOSIT_SATANG,
  MIN_DEPOSIT_SATANG,
  processBankEvent,
} from "@/lib/services";
import { isAdmin } from "@/lib/session";

// ทุก action ระบุตัวลูกค้าจาก session cookie เท่านั้น (ไม่รับ userId จาก client)

export type DepositInfo = { id: number; payAmountSatang: number; expiresAt: number };

export async function createMyDeposit(
  amountBaht: number,
): Promise<{ ok: true; deposit: DepositInfo } | { ok: false; error: string }> {
  const userId = await requireCustomerId();

  if (!Number.isInteger(amountBaht)) {
    return { ok: false, error: "กรุณากรอกจำนวนเงินเป็นบาทเต็ม" };
  }
  const base = amountBaht * 100;
  if (base < MIN_DEPOSIT_SATANG || base > MAX_DEPOSIT_SATANG) {
    return {
      ok: false,
      error: `ฝากได้ ${formatSatang(MIN_DEPOSIT_SATANG)} – ${formatSatang(MAX_DEPOSIT_SATANG)} บาท`,
    };
  }

  const r = await createDeposit(userId, base);
  if (!r.ok) {
    return {
      ok: false,
      error:
        r.error === "receiver_not_configured"
          ? "ระบบยังไม่พร้อมรับฝากเงิน กรุณาติดต่อผู้ดูแล"
          : "ตอนนี้มีรายการฝากยอดนี้เยอะเกินไป ลองใหม่ภายหลัง",
    };
  }
  return {
    ok: true,
    deposit: {
      id: r.deposit.id,
      payAmountSatang: r.deposit.amount_satang,
      expiresAt: r.deposit.expires_at,
    },
  };
}

export async function pollMyDeposit(
  depositId: number,
): Promise<{ ok: true; status: "pending" | "paid" | "expired"; balanceSatang: number } | { ok: false }> {
  const userId = await requireCustomerId();
  const dep = await getDeposit(depositId);
  // ดูได้เฉพาะรายการของตัวเอง
  if (!dep || dep.user_id !== userId) return { ok: false };
  const user = await getUser(userId);
  return { ok: true, status: dep.status, balanceSatang: user?.balance_satang ?? 0 };
}

export async function logoutCustomer(): Promise<void> {
  await clearCustomerSession();
  revalidatePath("/wallet");
  redirect("/login");
}

/** เฉพาะ dev + แอดมินที่ล็อกอินอยู่: จำลองข้อความเงินเข้า (ไม่มีเงินจริง) */
export async function simulateMyTransfer(depositId: number): Promise<{ message: string }> {
  const userId = await requireCustomerId();
  if (process.env.NODE_ENV === "production" || !(await isAdmin())) {
    return { message: "ไม่อนุญาต" };
  }
  const dep = await getDeposit(depositId);
  const receiver = await getReceiver();
  if (!dep || dep.user_id !== userId || !receiver) return { message: "ไม่พบรายการ" };

  // รูปแบบเดียวกับข้อความจริง: เลขบัญชีเห็นเฉพาะหลักที่ 6–9
  const text = `บัญชีหลัก(xxx-x-x${receiver.accountNo.slice(5, 9)}-x) ฝาก/รับเงิน ${formatSatang(dep.amount_satang)} บาท (รับโอนเงิน)`;
  const r = await processBankEvent({ eventId: `sim-${Date.now()}-${depositId}`, text });
  return { message: r.result };
}
