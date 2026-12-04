import type { Receiver } from "@/features/settings/models/receiver.model";

export type DepositStatus = "pending" | "paid" | "expired";

export interface DepositRow {
  id: number;
  user_id: number;
  base_satang: number;
  amount_satang: number;
  status: DepositStatus;
  created_at: number;
  expires_at: number;
  paid_at: number | null;
}

export type DepositWithUser = DepositRow & { first_name: string; last_name: string };

export type CreateDepositError = "no_free_amount" | "receiver_not_configured";

export type CreateDepositResult =
  { ok: true; deposit: DepositRow; receiver: Receiver } | { ok: false; error: CreateDepositError };
