export type BankMessageKind = "deposit" | "withdrawal";

export type BankEventStatus = "matched" | "unmatched" | "ignored";

export interface ParsedBankMessage {
  kind: BankMessageKind;
  amountSatang: number;
  accountMask: string;
  description: string;
}

export interface BankEventRow {
  id: number;
  kind: string;
  amount_satang: number;
  raw_text: string;
  received_at: number;
  status: BankEventStatus;
  note: string | null;
  deposit_id: number | null;
  sender_name?: string | null;
}
