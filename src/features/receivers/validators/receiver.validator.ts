import { isBankCode } from "@/features/banks";
import type { SaveReceiverRequest } from "../requests/save-receiver.request";

export type ReceiverValidation = { ok: true; value: SaveReceiverRequest } | { ok: false; error: string };

export function validateReceiver(formData: FormData): ReceiverValidation {
  const label = String(formData.get("label") ?? "").trim() || "บัญชีรับเงิน";
  const bank = String(formData.get("bank") ?? "");
  const accountNo = String(formData.get("accountNo") ?? "").replace(/[\s-]/g, "");
  const accountName = String(formData.get("accountName") ?? "").trim();

  if (label.length > 40) return { ok: false, error: "ชื่อเรียกบัญชียาวเกินไป (ไม่เกิน 40 ตัวอักษร)" };
  if (!isBankCode(bank)) return { ok: false, error: "กรุณาเลือกธนาคาร" };
  if (!/^\d{10,15}$/.test(accountNo)) return { ok: false, error: "เลขที่บัญชีต้องเป็นตัวเลข 10–15 หลัก" };
  if (!accountName || accountName.length > 100) {
    return { ok: false, error: "กรุณากรอกชื่อบัญชี (ไม่เกิน 100 ตัวอักษร)" };
  }
  return { ok: true, value: { label, bank, accountNo, accountName } };
}
