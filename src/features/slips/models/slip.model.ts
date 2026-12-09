import type { SlipMode } from "@/features/merchants/models/merchant.model";

export type { SlipMode };

export interface SlipParty {
  name: string;
  /** Bank code or free text, shown as the bank's Thai name when it is a known code. */
  bank: string;
  /** Digits as entered; only the last four are ever printed. */
  accountNo: string;
}

export interface SlipData {
  shopName: string;
  amountSatang: number;
  feeSatang: number;
  paidAt: number;
  reference: string;
  memo: string;
  from: SlipParty;
  to: SlipParty;
  verifyCode: string;
  /** Public link token (/slip/<token>). Empty for sample slips. */
  token: string;
}

export const SLIP_MODES: { value: SlipMode; label: string; description: string }[] = [
  {
    value: "auto",
    label: "สร้างอัตโนมัติ",
    description: "ระบบออกสลิปให้ทันทีที่ได้รับเงิน ลูกค้าเห็นสลิปเองและเปิดดูย้อนหลังได้ (ค่าเริ่มต้น)",
  },
  {
    value: "manual",
    label: "สร้างเอง",
    description: "ไม่ออกให้อัตโนมัติ ทีมงานกด “ออกสลิป” ที่หน้าธุรกรรมเมื่อต้องการ ลูกค้าจะเห็นเฉพาะรายการที่ออกแล้ว",
  },
  { value: "off", label: "ไม่ต้องสร้าง", description: "ไม่มีสลิปเลย ทั้งฝั่งลูกค้าและหลังบ้าน" },
];

export const SLIP_ACCENTS = [
  { key: "green", label: "เขียว", color: "#059669" },
  { key: "blue", label: "น้ำเงิน", color: "#2563eb" },
  { key: "violet", label: "ม่วง", color: "#7c3aed" },
  { key: "amber", label: "ส้ม", color: "#d97706" },
  { key: "ink", label: "ดำ", color: "#0f1117" },
] as const;

export type SlipAccent = (typeof SLIP_ACCENTS)[number]["key"];
