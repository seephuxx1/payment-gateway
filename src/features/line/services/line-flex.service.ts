import type { BankSender } from "@/features/bank-events/requests/bank-webhook.request";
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

function flexToBankText(flexJson: string): string | null {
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

export interface LineBankEvent {
  text: string;
  sender?: BankSender;
  recipient?: BankSender;
}

const DEPOSIT_TITLES = ["เงินเข้า", "รายการเงินเข้า"];
const WITHDRAWAL_TITLES = ["เงินออก", "รายการเงินออก"];
const NEGATIVE_AMOUNT_PATTERN = /^-([\d,]+\.\d{2})\s*บาท$/;
const RECIPIENT_PATTERN = /(?:โอนไป|ถอนไป|โอนเงินไป)\s+(\S+)\s+([Xx*]?\d+)\s+([\s\S]+)$/;
const SIGNED_AMOUNT_PATTERN = /^\+?([\d,]+\.\d{2})\s*บาท$/;
const LATIN_SENDER_PATTERN = /^([A-Za-z]+)\s+([Xx*][Xx*\d-]*)$/;
const NAMED_SENDER_PATTERN = /^([\s\S]*?)\s+([Xx*]-?\d{2,})(?:\s*\n\s*([\s\S]+))?\s*$/;
const CONNEXT_ALT_PATTERN = /เงินเข้า:?\s*\+?([\d,]+\.\d{2})\s*บาท.*?เข้าบัญชี\s*([Xx*][Xx*\d-]*)/;
const SCB_ALT_PATTERN = /รายการเงินเข้า\s*([\d,]+\.\d{2})\s*บาท\s*เข้าบัญชี\s*([Xx*][Xx*\d-]*)/;

function labelValue(texts: string[], label: string): string | undefined {
  const index = texts.findIndex((text) => text.replace(/[:：\s]+$/, "") === label);
  return index >= 0 ? texts[index + 1] : undefined;
}

function toDepositText(mask: string, amount: string): string {
  return `บัญชีหลัก(${mask}) ฝาก/รับเงิน ${amount} บาท (รับโอนเงิน)`;
}

interface FromAccount {
  name: string | null;
  bank: string | null;
  accountMask: string | null;
}

function parseFromAccount(value: string | undefined): FromAccount {
  const text = (value ?? "").trim();
  const latin = LATIN_SENDER_PATTERN.exec(text);
  if (latin) return { name: null, bank: latin[1], accountMask: latin[2] };
  const named = NAMED_SENDER_PATTERN.exec(text);
  if (named) return { name: named[1].trim() || null, bank: named[3]?.trim() || null, accountMask: named[2] };
  return { name: null, bank: null, accountMask: null };
}

function toWithdrawalText(mask: string, amount: string): string {
  return `บัญชีหลัก(${mask}) ถอน/โอนเงิน ${amount} บาท (โอนเงิน)`;
}

function parseOutgoing(texts: string[]): LineBankEvent | null {
  const title = texts.find((text) => WITHDRAWAL_TITLES.includes(text.replace(/[:：\s]+$/, "")));
  if (!title) return null;
  const negative = texts.find((text) => NEGATIVE_AMOUNT_PATTERN.test(text));
  const amount = NEGATIVE_AMOUNT_PATTERN.exec(negative ?? "")?.[1];
  const mask = labelValue(texts, "จากบัญชี");
  if (!amount || !mask) return null;

  const text = toWithdrawalText(mask.trim(), amount);
  const detail = RECIPIENT_PATTERN.exec(labelValue(texts, "รายการ") ?? "");
  if (!detail) return { text };
  return { text, recipient: { name: detail[3].trim(), bank: detail[1], accountMask: detail[2] } };
}

function connextFlexToEvent(flexJson: string): LineBankEvent | null {
  let texts: string[];
  try {
    texts = collectTexts(JSON.parse(flexJson), []);
  } catch {
    return null;
  }
  const title = texts.find((text) => DEPOSIT_TITLES.includes(text.replace(/[:：\s]+$/, "")));
  if (!title) return parseOutgoing(texts);

  const signedAmount = texts.find((text) => text.startsWith("+") && SIGNED_AMOUNT_PATTERN.test(text));
  const amount = SIGNED_AMOUNT_PATTERN.exec(
    labelValue(texts, title.replace(/[:：\s]+$/, "")) ?? signedAmount ?? "",
  )?.[1];
  const mask = labelValue(texts, "เข้าบัญชี");
  if (!amount || !mask) return null;

  const text = toDepositText(mask, amount);
  const from = parseFromAccount(labelValue(texts, "จากบัญชี"));
  const name = labelValue(texts, "ผู้โอน") ?? from.name;
  if (!name) return { text };

  return { text, sender: { name, bank: from.bank, accountMask: from.accountMask } };
}

export function messageToBankEvent(message: LineMessage): LineBankEvent | null {
  const metadata = message.contentMetadata ?? {};
  if (metadata.FLEX_JSON) {
    const connext = connextFlexToEvent(metadata.FLEX_JSON);
    if (connext) return connext;
    const kbank = flexToBankText(metadata.FLEX_JSON);
    if (kbank) return { text: kbank };
  }
  const alt = metadata.ALT_TEXT ?? "";
  const altMatch = CONNEXT_ALT_PATTERN.exec(alt) ?? SCB_ALT_PATTERN.exec(alt);
  if (altMatch) return { text: toDepositText(altMatch[2], altMatch[1]) };
  return alt ? { text: alt } : null;
}
