import type { ReactNode } from "react";

export type WalletStep = "amount" | "pay" | "done" | "expired";

export type HistoryTone = "green" | "amber" | "slate" | "rose";

export interface WalletUser {
  name: string;
  username: string | null;
  bank: string;
  accountTail: string;
  balanceSatang: number;
  blocked: boolean;
}

export interface WalletHistoryItem {
  key: string;
  title: string;
  label: string;
  tone: HistoryTone;
  sign: "+" | "-";
  amountSatang: number;
  createdAt: number;
}

export interface ReceiverInfo {
  id: number;
  label: string;
  bank: string;
  accountNo: string;
  accountName: string;
}

export interface DepositInfo {
  id: number;
  payAmountSatang: number;
  expiresAt: number;
  matchBy: "amount" | "sender";
  /** Paid straight to another customer's account; credited once that customer confirms receipt. */
  pooled?: boolean;
  receiver: ReceiverInfo;
}

export interface WalletFlowProps {
  shopSlug: string;
  user: WalletUser;
  receivers: ReceiverInfo[];
  initialDeposit: DepositInfo | null;
  history: WalletHistoryItem[];
  showSimulate: boolean;
  lastPaidDepositId: number | null;
  withdrawEnabled: boolean;
  modeSwitch?: ReactNode;
}
