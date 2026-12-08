export type MerchantStatus = "active" | "suspended";

export interface MerchantRow {
  id: number;
  slug: string;
  name: string;
  email: string;
  password_hash: string;
  webhook_secret: string;
  status: MerchantStatus;
  created_at: number;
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
  receiver_bank: string | null;
  receiver_account_no: string | null;
  line_state: string | null;
  line_last_poll_at: number | null;
}
