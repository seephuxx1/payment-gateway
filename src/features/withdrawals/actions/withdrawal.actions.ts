"use server";

import { revalidatePath } from "next/cache";
import { ROUTES } from "@/config/constants";
import { query } from "@/shared/db";
import { requireAccess } from "@/features/auth/services/merchant-session.service";
import { WITHDRAWAL_ERROR_MESSAGE } from "../constants/withdrawal-display";
import { confirmContribution, setPooling } from "../services/pooled-payout.service";
import { approveWithdrawal, markWithdrawalPaid, rejectWithdrawal } from "../services/withdrawal.service";

export type WithdrawalActionResult = { ok: true } | { ok: false; error: string };

function toResult(result: { ok: true } | { ok: false; error: string }): WithdrawalActionResult {
  revalidatePath(ROUTES.adminWithdrawals);
  return result.ok ? { ok: true } : { ok: false, error: WITHDRAWAL_ERROR_MESSAGE[result.error] ?? "ทำรายการไม่สำเร็จ" };
}

export async function approveWithdrawalAction(id: number): Promise<WithdrawalActionResult> {
  const access = await requireAccess("withdrawals.manage");
  return toResult(await approveWithdrawal(access.merchant.id, id, access.actor));
}

export async function rejectWithdrawalAction(id: number, reason: string): Promise<WithdrawalActionResult> {
  const access = await requireAccess("withdrawals.manage");
  const clean = reason.trim().slice(0, 120);
  if (clean.length < 3) return { ok: false, error: "กรุณาระบุเหตุผลที่ปฏิเสธ" };
  return toResult(await rejectWithdrawal(access.merchant.id, id, clean, access.actor));
}

export async function markWithdrawalPaidAction(id: number, note: string): Promise<WithdrawalActionResult> {
  const access = await requireAccess("withdrawals.manage");
  return toResult(await markWithdrawalPaid(access.merchant.id, id, access.actor, note.trim().slice(0, 120) || null));
}

/** Cheap check used by the live list: how many requests are newer than the one the page last saw. */
export async function fetchWithdrawalPulse(afterId: number): Promise<{ newCount: number; newestId: number }> {
  const access = await requireAccess("withdrawals.read");
  const { rows } = await query<{ n: number; newest: number | null }>(
    "SELECT count(*)::int AS n, max(id) AS newest FROM withdrawals WHERE merchant_id = $1 AND id > $2",
    [access.merchant.id, afterId],
  );
  return { newCount: rows[0].n, newestId: Number(rows[0].newest ?? afterId) };
}

export async function setPoolingAction(id: number, open: boolean): Promise<WithdrawalActionResult> {
  const access = await requireAccess("withdrawals.manage");
  return toResult(await setPooling(access.merchant.id, id, open, access.actor));
}

export async function confirmContributionAction(depositId: number): Promise<WithdrawalActionResult> {
  const access = await requireAccess("withdrawals.manage");
  return toResult(await confirmContribution(access.merchant.id, depositId, access.actor));
}
