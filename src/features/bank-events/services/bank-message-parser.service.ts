import { parseBahtToSatang } from "@/shared/utils/money";
import type { ParsedBankMessage } from "../models/bank-event.model";

const DEPOSIT_LABEL = "ฝาก/รับเงิน";

const MESSAGE_PATTERN = /^.*?\(([^)]+)\)\s+(ฝาก\/รับเงิน|ถอน\/โอนเงิน)\s+([\d,]+\.\d{2})\s+บาท(?:\s*\((.+)\))?\s*$/u;

export function maskMatchesAccount(mask: string, accountNo: string): boolean {
  const visible = mask.replace(/\D/g, "");
  return visible.length >= 3 && accountNo.includes(visible);
}

export function parseBankMessage(text: string): ParsedBankMessage | null {
  const match = MESSAGE_PATTERN.exec(text.trim());
  if (!match) return null;
  const amountSatang = parseBahtToSatang(match[3]);
  if (amountSatang === null || amountSatang <= 0) return null;
  return {
    kind: match[2] === DEPOSIT_LABEL ? "deposit" : "withdrawal",
    amountSatang,
    accountMask: match[1],
    description: match[4] ?? "",
  };
}
