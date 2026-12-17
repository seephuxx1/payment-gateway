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
  withdraw_fee_bps: number;
  withdraw_fee_fixed_satang: number;
  min_withdraw_satang: number;
  max_withdraw_satang: number;
  sandbox_of: number | null;
  admin_allowed_ips: string[];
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
  allowed_ips: string[];
  last_ip: string | null;
  blocked_ip: string | null;
  blocked_count: number;
  blocked_at: number | null;
}

export type CreateMerchantError = "duplicate_email" | "duplicate_slug";

export type CreateMerchantResult = { ok: true; merchant: MerchantRow } | { ok: false; error: CreateMerchantError };

export type ChangePasswordError = "wrong_password";
