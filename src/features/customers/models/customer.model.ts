import type { DepositRow } from "@/features/deposits/models/deposit.model";
import type { UserRow } from "@/features/users";
import type { WithdrawalRow } from "@/features/withdrawals";

export interface CustomerListRow extends UserRow {
  deposit_count: number;
  deposit_sum: number;
  last_deposit_at: number | null;
}

export interface LedgerEntry {
  id: number;
  delta_satang: number;
  reason: string;
  created_at: number;
  note: string | null;
  actor: string | null;
  deposit_id: number | null;
  withdrawal_id: number | null;
}

export interface CustomerDetail {
  user: UserRow;
  stats: { depositCount: number; depositSatang: number; withdrawnSatang: number; pendingWithdrawals: number };
  deposits: DepositRow[];
  withdrawals: WithdrawalRow[];
  ledger: LedgerEntry[];
}

export interface CustomerFilters {
  q: string;
  status: "all" | "blocked";
  page: number;
}
