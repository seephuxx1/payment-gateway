export type SlipMode = "auto" | "manual" | "off";

export type MerchantStatus = "pending" | "active" | "suspended" | "rejected";

export interface MerchantRow {
  id: number;
  slug: string;
  name: string;
  email: string;
  password_hash: string;
  webhook_secret: string;
  status: MerchantStatus;
  created_at: number;
  agent_id: number | null;
  fee_bps: number;
  fee_fixed_satang: number;
  min_deposit_satang: number;
  max_deposit_satang: number;
  withdraw_enabled: boolean;
  slip_mode: SlipMode;
  withdraw_fee_bps: number;
  withdraw_fee_fixed_satang: number;
  min_withdraw_satang: number;
  max_withdraw_satang: number;
}

export interface ApiKeyRow {
  id: number;
  merchant_id: number;
  label: string;
  prefix: string;
  key_hash: string;
  created_at: number;
  last_used_at: number | null;
  revoked_at: number | null;
  scopes: string[];
}

export type CreateMerchantError = "duplicate_email" | "duplicate_slug";

export type CreateMerchantResult = { ok: true; merchant: MerchantRow } | { ok: false; error: CreateMerchantError };

export type ChangePasswordError = "wrong_password";

export interface MerchantSummary {
  id: number;
  slug: string;
  name: string;
  email: string;
  status: MerchantStatus;
  created_at: number;
  customers: number;
  paid_count: number;
  paid_sum: number;
  receiver_count: number;
  line_ok_count: number;
  line_bad_count: number;
  fee_sum: number;
  agent_id: number | null;
  fee_bps: number;
  fee_fixed_satang: number;
  min_deposit_satang: number;
  max_deposit_satang: number;
}
