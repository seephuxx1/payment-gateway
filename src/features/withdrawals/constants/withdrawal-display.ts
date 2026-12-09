import type { WithdrawalStatus } from "../models/withdrawal.model";

export const WITHDRAWAL_STATUS_LABEL: Record<WithdrawalStatus, string> = {
  pending: "รอตรวจสอบ",
  approved: "อนุมัติแล้ว รอโอน",
  paid: "โอนแล้ว",
  rejected: "ปฏิเสธ",
  cancelled: "ยกเลิก",
};

export const WITHDRAWAL_STATUS_TONE = {
  pending: "amber",
  approved: "amber",
  paid: "green",
  rejected: "rose",
  cancelled: "slate",
} as const;

export const WITHDRAWAL_ERROR_MESSAGE: Record<string, string> = {
  disabled: "ร้านนี้ยังไม่เปิดให้ถอนเครดิต",
  below_min: "ยอดถอนต่ำกว่าขั้นต่ำ",
  above_max: "ยอดถอนเกินวงเงินสูงสุด",
  insufficient_balance: "เครดิตไม่พอ",
  customer_blocked: "บัญชีนี้ถูกระงับการทำรายการ",
  fee_exceeds_amount: "ยอดถอนน้อยกว่าค่าธรรมเนียม",
  not_found: "ไม่พบรายการ",
  external_ref_conflict: "เลขอ้างอิงนี้เคยใช้กับคำขออื่นแล้ว",
  invalid_state: "สถานะรายการไม่รองรับการทำรายการนี้",
};

export function withdrawalRef(id: number): string {
  return `WD-${String(id).padStart(6, "0")}`;
}
