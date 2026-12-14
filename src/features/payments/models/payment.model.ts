import type { DepositRow, DepositStatus } from "@/features/deposits/models/deposit.model";

export type PaymentStatusFilter = "all" | DepositStatus;
export type PaymentMethodFilter = "all" | "amount" | "sender" | "direct" | "slip";

export interface PaymentFilters {
  q: string;
  status: PaymentStatusFilter;
  method: PaymentMethodFilter;
  from: string;
  to: string;
  page: number;
}

export interface PaymentListRow extends DepositRow {
  first_name: string;
  last_name: string;
  username: string | null;
}

export interface PaymentList {
  now: number;
  rows: PaymentListRow[];
  total: number;
  paidCount: number;
  paidSatang: number;
  page: number;
  pageSize: number;
  pageCount: number;
}

export interface PaymentDetail {
  now: number;
  deposit: DepositRow;
  customer: {
    id: number;
    first_name: string;
    last_name: string;
    username: string | null;
    bank: string;
    account_no: string;
    balance_satang: number;
  };
  event: { id: number; raw_text: string; received_at: number; note: string | null } | null;
  ledgerSatang: number | null;
}
