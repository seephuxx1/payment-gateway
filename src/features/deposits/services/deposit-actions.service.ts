import { recordAudit, type AuditActor } from "@/features/audit";
import { emitEvent } from "@/features/webhooks";
import { formatSatang } from "@/shared/utils/money";
import type { CancelDepositResult } from "../models/deposit.model";
import { referenceOf } from "../constants/deposit-display";
import { cancelDeposit } from "./deposit.service";

export async function cancelDepositAndNotify(
  merchantId: number,
  depositId: number,
  actor: AuditActor,
  userId?: number,
): Promise<CancelDepositResult> {
  const result = await cancelDeposit(merchantId, depositId, userId);
  if (result.ok) {
    const deposit = result.deposit;
    void emitEvent(
      merchantId,
      "deposit.cancelled",
      {
        depositId: deposit.id,
        userId: deposit.user_id,
        externalRef: deposit.external_ref,
        amount: formatSatang(deposit.amount_satang),
      },
      { refType: "deposit", refId: deposit.id },
    ).catch(() => undefined);
    void recordAudit({
      merchantId,
      actor,
      action: "deposit.cancelled",
      summary: `ยกเลิกรายการ ${referenceOf(deposit.id)} (฿${formatSatang(deposit.amount_satang)})`,
      targetType: "deposit",
      targetId: deposit.id,
    });
  }
  return result;
}
