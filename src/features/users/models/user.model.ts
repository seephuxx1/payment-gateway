export interface UserRow {
  id: number;
  merchant_id: number;
  username: string | null;
  password_hash: string | null;
  first_name: string;
  last_name: string;
  bank: string;
  account_no: string;
  balance_satang: number;
  created_at: number;
  blocked_at: number | null;
  sender_alias: string | null;
}

export type RegisterUserError = "duplicate_account" | "duplicate_username";

export type RegisterUserResult = { ok: true; user: UserRow } | { ok: false; error: RegisterUserError };
