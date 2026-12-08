import { BANKS } from "@/features/banks/constants/banks.constants";
import type { BankSender } from "../requests/bank-webhook.request";

const TITLE_PATTERN = /^(นางสาว|น\.ส\.|นส\.|นาย|นาง|ด\.ช\.|ด\.ญ\.|mr\.?|mrs\.?|miss|ms\.?)/i;
const MIN_JOINED_NAME_LENGTH = 6;

export interface SenderIdentity {
  firstName: string;
  lastName: string;
  bank: string;
  accountNo: string;
}

function squash(value: string): string {
  return value.replace(/[\s.]/g, "").toLowerCase();
}

function stripTitle(value: string): string {
  return value.replace(/[*•]/g, " ").trim().replace(TITLE_PATTERN, "").trim();
}

function namesMatch(identity: SenderIdentity, senderName: string): boolean {
  const first = squash(identity.firstName);
  const last = squash(identity.lastName);
  if (!first || !last) return false;

  const tokens = stripTitle(senderName).split(/\s+/).filter(Boolean);
  if (tokens.length >= 2) {
    const senderFirst = squash(tokens[0]);
    const senderLast = squash(tokens.slice(1).join(""));
    if (senderFirst === first && senderLast.length > 0 && last.startsWith(senderLast)) return true;
  }

  const joined = squash(stripTitle(senderName));
  const expected = `${first}${last}`;
  if (joined === expected) return true;
  const [shorter, longer] = joined.length <= expected.length ? [joined, expected] : [expected, joined];
  return shorter.length >= MIN_JOINED_NAME_LENGTH && longer.startsWith(shorter);
}

const BANK_ALIASES: Record<string, string> = {
  KBNK: "KBANK",
  KBANK: "KBANK",
  KBK: "KBANK",
  KRUNGTHAI: "KTB",
  SCBT: "SCB",
  BAY: "BAY",
  KRUNGSRI: "BAY",
  TMB: "TTB",
  TMBTHANACHART: "TTB",
  BBL: "BBL",
  GSB: "GSB",
};

function resolveBankCode(value: string): string {
  const latin = value.replace(/[^a-z]/gi, "").toUpperCase();
  if (latin) return BANK_ALIASES[latin] ?? latin;
  const compact = squash(value);
  const hit = BANKS.find((bank) => {
    const name = squash(bank.name);
    return bank.code !== "OTHER" && (compact.includes(name) || name.includes(compact));
  });
  return hit?.code ?? compact;
}

const THAI_CHARACTER = /[\u0E00-\u0E7F]/;

function nameVerdict(identity: SenderIdentity, senderName: string): "match" | "mismatch" | "unknown" {
  const identityIsThai = THAI_CHARACTER.test(`${identity.firstName}${identity.lastName}`);
  const senderIsThai = THAI_CHARACTER.test(senderName);
  if (identityIsThai !== senderIsThai) return "unknown";
  return namesMatch(identity, senderName) ? "match" : "mismatch";
}

export function senderMatches(identity: SenderIdentity, sender: BankSender): boolean {
  const verdict = nameVerdict(identity, sender.name);
  if (verdict === "mismatch") return false;

  const tail = (sender.accountMask ?? "").replace(/\D/g, "");
  const hasTail = tail.length >= 3;
  if (hasTail && !identity.accountNo.endsWith(tail)) return false;

  const hasBank = Boolean(sender.bank) && identity.bank !== "OTHER";
  if (hasBank && resolveBankCode(identity.bank) !== resolveBankCode(sender.bank!)) return false;

  if (verdict === "unknown") return tail.length >= 4 && hasBank;
  return hasTail || hasBank;
}
