import { formatSatang } from "@/shared/utils/money";
import type { WithdrawalRow } from "../models/withdrawal.model";

export function toWithdrawalResponse(w: WithdrawalRow) {
  return {
    id: w.id,
    userId: w.user_id,
    externalRef: w.external_ref,
    status: w.status,
    amount: formatSatang(w.amount_satang),
    fee: formatSatang(w.fee_satang),
    net: formatSatang(w.net_satang),
    destination: { bank: w.dest_bank, accountNo: w.dest_account_no, accountName: w.dest_account_name },
    rejectReason: w.reject_reason,
    requestedAt: new Date(w.requested_at).toISOString(),
    paidAt: w.paid_at ? new Date(w.paid_at).toISOString() : null,
  };
}

const STATUS_BY_ERROR: Record<string, number> = {
  not_found: 404,
  external_ref_conflict: 409,
  customer_blocked: 403,
  disabled: 409,
  invalid_state: 409,
  insufficient_balance: 409,
};

export function withdrawalErrorResponse(error: string): Response {
  return Response.json({ error }, { status: STATUS_BY_ERROR[error] ?? 400 });
}
