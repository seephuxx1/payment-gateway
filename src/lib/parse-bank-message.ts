import { parseBahtToSatang } from "./money";

export type ParsedBankMessage = {
  kind: "deposit" | "withdrawal";
  amountSatang: number;
  /** เช่น "xxx-x-x1123-x" */
  accountMask: string;
  /** เช่น "รับโอนเงิน", "โอนเงิน", "ค่าธรรมเนียม" */
  description: string;
};

// ตัวอย่างข้อความ (ALT_TEXT ของ LINE OA ธนาคาร / แจ้งเตือนมือถือ):
//   บัญชีหลัก(xxx-x-x1123-x) ฝาก/รับเงิน 1,700.00 บาท (รับโอนเงิน)
//   บัญชีหลัก(xxx-x-x1123-x) ถอน/โอนเงิน 10.00 บาท (ค่าธรรมเนียม)
const PATTERN =
  /^.*?\(([^)]+)\)\s+(ฝาก\/รับเงิน|ถอน\/โอนเงิน)\s+([\d,]+\.\d{2})\s+บาท(?:\s*\((.+)\))?\s*$/u;

/**
 * เลขบัญชีในข้อความถูกปิดบางหลัก เช่น "xxx-x-x1123-x" (เห็นแค่หลักที่ 6–9)
 * -> เอาเฉพาะตัวเลขที่เห็น แล้วเช็กว่าเป็นส่วนหนึ่งของเลขบัญชีผู้รับที่ตั้งค่าไว้
 */
export function maskMatchesAccount(mask: string, accountNo: string): boolean {
  const visible = mask.replace(/\D/g, "");
  return visible.length >= 3 && accountNo.includes(visible);
}

export function parseBankMessage(text: string): ParsedBankMessage | null {
  const m = PATTERN.exec(text.trim());
  if (!m) return null;
  const amountSatang = parseBahtToSatang(m[3]);
  if (amountSatang === null || amountSatang <= 0) return null;
  return {
    kind: m[2] === "ฝาก/รับเงิน" ? "deposit" : "withdrawal",
    amountSatang,
    accountMask: m[1],
    description: m[4] ?? "",
  };
}
