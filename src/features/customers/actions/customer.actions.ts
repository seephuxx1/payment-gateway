"use server";

import { revalidatePath } from "next/cache";
import { ROUTES } from "@/config/constants";
import type { ActionState } from "@/features/auth/responses/auth.response";
import { requireAccess } from "@/features/auth/services/merchant-session.service";
import { adjustBalance, setCustomerBlocked } from "../services/customer.service";

const ERRORS = {
  not_found: "ไม่พบลูกค้า",
  insufficient_balance: "เครดิตไม่พอสำหรับการหักยอดนี้",
  invalid_amount: "จำนวนเงินไม่ถูกต้อง",
} as const;

export async function adjustBalanceAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const access = await requireAccess("customers.manage");
  const userId = Number(formData.get("userId"));
  const direction = formData.get("direction") === "debit" ? -1 : 1;
  const baht = Number(String(formData.get("amount") ?? "").replace(/,/g, ""));
  const reason = String(formData.get("reason") ?? "").trim();

  if (!Number.isInteger(userId)) return { error: ERRORS.not_found };
  if (!Number.isFinite(baht) || baht <= 0 || baht > 1_000_000) return { error: ERRORS.invalid_amount };
  if (reason.length < 3 || reason.length > 120) return { error: "กรุณาระบุเหตุผล (3–120 ตัวอักษร)" };

  const result = await adjustBalance(
    access.merchant.id,
    userId,
    direction * Math.round(baht * 100),
    reason,
    access.actor,
  );
  if (!result.ok) return { error: ERRORS[result.error] };
  revalidatePath(`${ROUTES.adminCustomers}/${userId}`);
  return { ok: true };
}

export async function blockCustomerAction(userId: number, blocked: boolean): Promise<ActionState> {
  const access = await requireAccess("customers.manage");
  if (!(await setCustomerBlocked(access.merchant.id, userId, blocked, access.actor)))
    return { error: ERRORS.not_found };
  revalidatePath(`${ROUTES.adminCustomers}/${userId}`);
  return { ok: true };
}
