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
  /** Link to the payment slip, when the shop shows one for this payment. */
  slipHref?: string | null;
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
  /** The shop issues payment slips, so the memo field is offered. */
  slipEnabled: boolean;
  modeSwitch?: ReactNode;
}
