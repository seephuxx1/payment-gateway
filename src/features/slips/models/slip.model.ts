export interface SlipParty {
  name: string;
  bank: string;
  accountNo: string;
}

export interface SlipData {
  title: string;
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
