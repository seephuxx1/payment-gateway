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
  pooled_disabled: "ร้านนี้ยังไม่เปิดระบบรับยอดจากผู้ฝาก",
  pooled_pending: "มีผู้ฝากกำลังโอนเข้าบัญชีนี้อยู่ รอยืนยันหรือรอให้หมดเวลาก่อน",
  pooled_active: "มีผู้ฝากโอนให้รายการนี้แล้ว ไม่สามารถปฏิเสธได้",
  over_filled: "ยอดเกินที่ต้องโอนแล้ว ยืนยันรายการนี้ไม่ได้",
};

export const PAID_VIA_SHORT = {
  auto: "ยืนยันอัตโนมัติ",
  manual: "ยืนยันโดยทีมงาน",
  pooled: "รับจากผู้ฝาก",
} as const;

export const PAID_VIA_LONG = {
  auto: "ยืนยันอัตโนมัติจากข้อความเงินออก",
  manual: "ยืนยันโดยทีมงาน",
  pooled: "ผู้ฝากโอนเข้าบัญชีโดยตรงครบยอด",
} as const;

export function withdrawalRef(id: number): string {
  return `WD-${String(id).padStart(6, "0")}`;
}
