export interface SlipParty {
  name: string;
  /** Bank code or free text, shown as the bank's Thai name when it is a known code. */
  bank: string;
  /** Digits as entered; only the last four are ever printed. */
  accountNo: string;
  /** Shown instead of the account when there is none (default: the shop's own account). */
  detail?: string;
}

export interface SlipData {
  /** Heading under the shop name, e.g. "ใบสลิปการโอนเงิน". */
  title: string;
  /** Text of the status pill, e.g. "โอนสำเร็จ". */
  statusLabel: string;
  shopName: string;
  amountSatang: number;
  feeSatang: number;
  paidAt: number;
  reference: string;
  memo: string;
  from: SlipParty;
  to: SlipParty;
  verifyCode: string;
}

export const SLIP_ACCENTS = [
  { key: "green", label: "เขียว", color: "#059669" },
  { key: "blue", label: "น้ำเงิน", color: "#2563eb" },
  { key: "violet", label: "ม่วง", color: "#7c3aed" },
  { key: "amber", label: "ส้ม", color: "#d97706" },
  { key: "ink", label: "ดำ", color: "#0f1117" },
] as const;

export type SlipAccent = (typeof SLIP_ACCENTS)[number]["key"];
