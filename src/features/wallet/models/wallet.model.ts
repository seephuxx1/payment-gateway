import type { DepositStatus } from "@/features/deposits";
import type { Receiver } from "@/features/settings/models/receiver.model";

export type WalletStep = "amount" | "pay" | "done" | "expired";

export interface WalletUser {
  name: string;
  username: string | null;
  bank: string;
  accountTail: string;
  balanceSatang: number;
}

export interface WalletHistoryItem {
  id: number;
  amountSatang: number;
  status: DepositStatus;
  createdAt: number;
}

export interface WalletFlowProps {
  shopSlug: string;
  user: WalletUser;
  receiver: Receiver | null;
  initialDeposit: DepositInfo | null;
  history: WalletHistoryItem[];
  showSimulate: boolean;
  directTopup: boolean;
  lastPaidDepositId: number | null;
}

export interface DepositInfo {
  id: number;
  payAmountSatang: number;
  expiresAt: number;
  matchBy: "amount" | "sender";
}
