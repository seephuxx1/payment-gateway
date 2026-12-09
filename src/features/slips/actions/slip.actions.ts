"use server";

import { revalidatePath } from "next/cache";
import { ROUTES } from "@/config/constants";
import { recordAudit } from "@/features/audit";
import { requireAccess } from "@/features/auth/services/merchant-session.service";
import { MAX_MEMO_LENGTH, readMemo } from "@/features/deposits/validators/deposit.validator";
import { referenceOf } from "@/features/deposits/constants/deposit-display";
import { issueSlip, revokeSlip } from "../services/slip.service";

export type SlipActionResult = { ok: true } | { ok: false; error: string };

export async function issueSlipAction(depositId: number, memo: string): Promise<SlipActionResult> {
  const access = await requireAccess("payments.manage");
  const note = readMemo(memo);
  if (note === "invalid") return { ok: false, error: `บันทึกช่วยจำต้องไม่เกิน ${MAX_MEMO_LENGTH} ตัวอักษร` };

  const result = await issueSlip(access.merchant.id, depositId, note);
  if (!result.ok) {
    return {
      ok: false,
      error: result.error === "wrong_mode" ? "ร้านนี้ไม่ได้ตั้งเป็นโหมดสร้างสลิปเอง" : "ไม่พบรายการที่ชำระแล้ว",
    };
  }
  await recordAudit({
    merchantId: access.merchant.id,
    actor: access.actor,
    action: "slip.issued",
    summary: `ออกสลิปให้รายการ ${referenceOf(depositId)}`,
    targetType: "deposit",
    targetId: depositId,
  });
  revalidatePath(`${ROUTES.adminPayments}/${depositId}`);
  return { ok: true };
}

export async function revokeSlipAction(depositId: number): Promise<SlipActionResult> {
  const access = await requireAccess("payments.manage");
  await revokeSlip(access.merchant.id, depositId);
  await recordAudit({
    merchantId: access.merchant.id,
    actor: access.actor,
    action: "slip.revoked",
    summary: `ถอนสลิปของรายการ ${referenceOf(depositId)}`,
    targetType: "deposit",
    targetId: depositId,
  });
  revalidatePath(`${ROUTES.adminPayments}/${depositId}`);
  return { ok: true };
}
