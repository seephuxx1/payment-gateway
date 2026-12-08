"use server";

import { revalidatePath } from "next/cache";
import { ROUTES } from "@/config/constants";
import { requireAccess } from "@/features/auth/services/merchant-session.service";
import { cancelDepositAndNotify, confirmDepositManually } from "@/features/deposits";
import { retryDelivery } from "@/features/webhooks";

export type PaymentActionResult = { ok: true } | { ok: false; error: string };

const ERRORS: Record<string, string> = {
  not_found: "ไม่พบรายการ",
  invalid_state: "สถานะรายการไม่รองรับการทำรายการนี้",
  customer_blocked: "ลูกค้าคนนี้ถูกระงับ",
  already_paid: "รายการนี้ชำระแล้ว",
  not_cancellable: "รายการนี้สิ้นสุดแล้ว",
};

export async function confirmDepositAction(id: number): Promise<PaymentActionResult> {
  const access = await requireAccess("payments.manage");
  const result = await confirmDepositManually(access.merchant.id, id, access.actor);
  if (!result.ok) return { ok: false, error: ERRORS[result.error] ?? "ทำรายการไม่สำเร็จ" };
  revalidatePath(`${ROUTES.adminPayments}/${id}`);
  return { ok: true };
}

export async function cancelDepositPanelAction(id: number): Promise<PaymentActionResult> {
  const access = await requireAccess("payments.manage");
  const result = await cancelDepositAndNotify(access.merchant.id, id, access.actor);
  if (!result.ok) return { ok: false, error: ERRORS[result.error] ?? "ทำรายการไม่สำเร็จ" };
  revalidatePath(`${ROUTES.adminPayments}/${id}`);
  return { ok: true };
}

export async function retryDeliveryAction(id: number, depositId: number): Promise<PaymentActionResult> {
  const access = await requireAccess("webhooks.manage");
  if (!(await retryDelivery(access.merchant.id, id))) return { ok: false, error: "ส่งซ้ำไม่ได้" };
  revalidatePath(`${ROUTES.adminPayments}/${depositId}`);
  return { ok: true };
}
