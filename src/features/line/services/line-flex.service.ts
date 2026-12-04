import type { LineMessage } from "../models/line.model";

const DEPOSIT_TITLE = "เงินเข้า";
const WITHDRAWAL_TITLE = "โอน/ถอน";
const AMOUNT_PATTERN = /([\d,]+\.\d{2})/;

function collectTexts(node: unknown, out: string[]): string[] {
  if (Array.isArray(node)) {
    for (const child of node) collectTexts(child, out);
  } else if (node && typeof node === "object") {
    const record = node as Record<string, unknown>;
    if (record.type === "text" && typeof record.text === "string") out.push(record.text.trim());
    for (const value of Object.values(record)) if (typeof value === "object") collectTexts(value, out);
  }
  return out;
}

function valueAfter(texts: string[], label: string): string | undefined {
  const index = texts.indexOf(label);
  return index >= 0 ? texts[index + 1] : undefined;
}

export function flexToBankText(flexJson: string): string | null {
  let texts: string[];
  try {
    texts = collectTexts(JSON.parse(flexJson), []);
  } catch {
    return null;
  }

  const title = texts[0] ?? "";
  const isDeposit = title.includes(DEPOSIT_TITLE);
  const isWithdrawal = title.includes(WITHDRAWAL_TITLE);
  if (!isDeposit && !isWithdrawal) return null;

  const mask = valueAfter(texts, isDeposit ? "เข้าบัญชี" : "จากบัญชี");
  const amount = AMOUNT_PATTERN.exec(valueAfter(texts, "จำนวนเงิน") ?? "")?.[1];
  if (!mask || !amount) return null;

  return isDeposit
    ? `บัญชีหลัก(${mask}) ฝาก/รับเงิน ${amount} บาท (รับโอนเงิน)`
    : `บัญชีหลัก(${mask}) ถอน/โอนเงิน ${amount} บาท (โอนเงิน)`;
}

export function messageToBankText(message: LineMessage): string | null {
  const metadata = message.contentMetadata ?? {};
  return (metadata.FLEX_JSON && flexToBankText(metadata.FLEX_JSON)) || metadata.ALT_TEXT || null;
}
