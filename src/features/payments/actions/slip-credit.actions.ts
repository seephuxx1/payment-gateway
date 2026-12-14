"use server";

import { revalidatePath } from "next/cache";
import { ROUTES } from "@/config/constants";
import { requireAccess } from "@/features/auth/services/merchant-session.service";
import { searchCustomers } from "@/features/customers";
import { creditFromSlip, MAX_SLIP_BYTES, type SlipCreditError } from "@/features/deposits";

export interface CustomerHit {
  id: number;
  name: string;
  username: string | null;
  bank: string;
  accountTail: string;
  balanceSatang: number;
}

export type SlipCreditActionResult =
  | { ok: true; depositId: number; customerName: string; amountSatang: number; balanceSatang: number }
  | { ok: false; error: string };

const ERRORS: Record<SlipCreditError, string> = {
  not_found: "ไม่พบลูกค้าคนนี้",
  customer_blocked: "ลูกค้าคนนี้ถูกระงับการทำรายการ",
  invalid_amount: "จำนวนเงินไม่ถูกต้อง",
  invalid_image: "ไฟล์ต้องเป็นรูปภาพ PNG, JPG หรือ WebP",
  too_large: "รูปใหญ่เกินไป (ไม่เกิน 6 MB)",
  duplicate_slip: "สลิปใบนี้เคยใช้เติมเครดิตไปแล้ว",
};

export async function searchSlipCustomersAction(text: string): Promise<CustomerHit[]> {
  const access = await requireAccess("payments.manage");
  if (text.trim().length < 2) return [];
  const users = await searchCustomers(access.merchant.id, text.trim());
  return users.map((user) => ({
    id: user.id,
    name: `${user.first_name} ${user.last_name}`,
    username: user.username,
    bank: user.bank,
    accountTail: user.account_no.slice(-4),
    balanceSatang: user.balance_satang,
  }));
}

/** Amount in baht as typed ("1,500" or "1500.75") to satang, or null when it is not a plain amount. */
function parseAmount(text: string): number | null {
  const match = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(text.replace(/[,\s]/g, ""));
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0") || 0);
}

export async function creditFromSlipAction(formData: FormData): Promise<SlipCreditActionResult> {
  const access = await requireAccess("payments.manage");
  const userId = Number(formData.get("userId"));
  const amountSatang = parseAmount(String(formData.get("amount") ?? ""));
  const file = formData.get("slip");
  const note = String(formData.get("note") ?? "");

  if (!Number.isInteger(userId) || userId <= 0) return { ok: false, error: "กรุณาเลือกลูกค้า" };
  if (amountSatang === null || amountSatang <= 0) return { ok: false, error: ERRORS.invalid_amount };
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "กรุณาแนบรูปสลิป" };
  if (file.size > MAX_SLIP_BYTES) return { ok: false, error: ERRORS.too_large };

  const result = await creditFromSlip({
    merchantId: access.merchant.id,
    userId,
    amountSatang,
    image: new Uint8Array(await file.arrayBuffer()),
    note,
    actor: access.actor,
  });
  if (!result.ok) {
    return {
      ok: false,
      error:
        result.error === "duplicate_slip" && result.existingDepositId
          ? `${ERRORS.duplicate_slip} (DP-${String(result.existingDepositId).padStart(6, "0")})`
          : ERRORS[result.error],
    };
  }
  revalidatePath(ROUTES.adminPayments);
  revalidatePath(`${ROUTES.adminCustomers}/${userId}`);
  return {
    ok: true,
    depositId: result.deposit.id,
    customerName: String(formData.get("customerName") ?? "").slice(0, 80),
    amountSatang,
    balanceSatang: result.balanceSatang,
  };
}
