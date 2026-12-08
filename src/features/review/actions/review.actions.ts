"use server";

import { revalidatePath } from "next/cache";
import { ROUTES } from "@/config/constants";
import { requireAccess } from "@/features/auth/services/merchant-session.service";
import { searchCustomers } from "@/features/customers";
import { creditEventToCustomer, dismissEvent } from "../services/review.service";

export type ReviewActionResult = { ok: true } | { ok: false; error: string };

const ERRORS: Record<string, string> = {
  not_found: "ไม่พบรายการนี้",
  invalid_state: "รายการนี้ถูกจัดการไปแล้ว",
  customer_not_found: "ไม่พบลูกค้า",
  customer_blocked: "ลูกค้าคนนี้ถูกระงับ",
};

export async function creditEventAction(eventId: number, userId: number): Promise<ReviewActionResult> {
  const access = await requireAccess("review.manage");
  const result = await creditEventToCustomer(access.merchant.id, eventId, userId, access.actor);
  if (!result.ok) return { ok: false, error: ERRORS[result.error] ?? "ทำรายการไม่สำเร็จ" };
  revalidatePath(ROUTES.adminReview);
  return { ok: true };
}

export async function dismissEventAction(eventId: number): Promise<ReviewActionResult> {
  const access = await requireAccess("review.manage");
  if (!(await dismissEvent(access.merchant.id, eventId, access.actor)))
    return { ok: false, error: ERRORS.invalid_state };
  revalidatePath(ROUTES.adminReview);
  return { ok: true };
}

export interface CustomerHit {
  id: number;
  name: string;
  username: string | null;
  bank: string;
  accountTail: string;
}

export async function searchCustomersAction(text: string): Promise<CustomerHit[]> {
  const access = await requireAccess("review.manage");
  if (text.trim().length < 2) return [];
  const users = await searchCustomers(access.merchant.id, text.trim());
  return users.map((user) => ({
    id: user.id,
    name: `${user.first_name} ${user.last_name}`,
    username: user.username,
    bank: user.bank,
    accountTail: user.account_no.slice(-4),
  }));
}
