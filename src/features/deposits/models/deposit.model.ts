import type { ReceiverAccount } from "@/features/receivers/models/receiver.model";

export type DepositStatus = "pending" | "paid" | "expired" | "cancelled";

export interface DepositRow {
  id: number;
  merchant_id: number;
  user_id: number;
  base_satang: number;
  amount_satang: number;
  status: DepositStatus;
  created_at: number;
  expires_at: number;
  paid_at: number | null;
  match_key: string | null;
  receiver_id: number | null;
  checkout_token: string | null;
  return_url: string | null;
  platform_fee_satang: number;
  external_ref: string | null;
  callback_url: string | null;
  callback_state: "pending" | "sent" | "failed" | null;
  callback_attempts: number;
  callback_next_at: number | null;
  memo: string | null;
  slip_issued_at: number | null;
}

export type DepositWithUser = DepositRow & { first_name: string; last_name: string };

export type CancelDepositError = "not_found" | "already_paid" | "not_cancellable";

export type CancelDepositResult = { ok: true; deposit: DepositRow } | { ok: false; error: CancelDepositError };

export type CreateDepositError =
  "no_free_amount" | "receiver_not_configured" | "external_ref_conflict" | "customer_blocked";

export type CreateDepositResult =
  | { ok: true; deposit: DepositRow; receiver: ReceiverAccount; existing: boolean }
  | { ok: false; error: CreateDepositError };
