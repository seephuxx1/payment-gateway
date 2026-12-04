import type { BankEventRow } from "@/features/bank-events/models/bank-event.model";
import type { DepositWithUser } from "@/features/deposits/models/deposit.model";

export interface Overview {
  now: number;
  users: number;
  totalBalanceSatang: number;
  paidTodayCount: number;
  paidTodaySatang: number;
  pending: number;
  unmatched: number;
  recentDeposits: DepositWithUser[];
  recentEvents: BankEventRow[];
}
