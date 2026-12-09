export type WithdrawalStatus = "pending" | "approved" | "paid" | "rejected" | "cancelled";

export interface WithdrawalRow {
  id: number;
  merchant_id: number;
  user_id: number;
  amount_satang: number;
  fee_satang: number;
  net_satang: number;
  status: WithdrawalStatus;
  dest_bank: string;
  dest_account_no: string;
  dest_account_name: string;
  external_ref: string | null;
  note: string | null;
  reject_reason: string | null;
  paid_via: "auto" | "manual" | "pooled" | null;
  pooled_at: number | null;
  decided_by: string | null;
  bank_event_id: number | null;
  requested_at: number;
  decided_at: number | null;
  paid_at: number | null;
}

export interface WithdrawalWithUser extends WithdrawalRow {
  first_name: string;
  last_name: string;
  username: string | null;
}

export type WithdrawalError =
  | "disabled"
  | "below_min"
  | "above_max"
  | "insufficient_balance"
  | "customer_blocked"
  | "fee_exceeds_amount"
  | "not_found"
  | "external_ref_conflict"
  | "invalid_state"
  | "pooled_disabled"
  | "pooled_pending"
  | "pooled_active"
  | "over_filled";

export type WithdrawalResult =
  { ok: true; withdrawal: WithdrawalRow; replay?: boolean } | { ok: false; error: WithdrawalError };
