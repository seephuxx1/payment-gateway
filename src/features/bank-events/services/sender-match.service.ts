import { BANKS } from "@/features/banks/constants/banks.constants";
import { hasThai, soundsLike } from "./name-sound";
import type { BankSender } from "../requests/bank-webhook.request";

const TITLE_PATTERN = /^(นางสาว|น\.ส\.|นส\.|นาย|นาง|ด\.ช\.|ด\.ญ\.|mr\.?|mrs\.?|miss|ms\.?)/i;
const MIN_JOINED_NAME_LENGTH = 6;

export interface SenderIdentity {
  firstName: string;
  lastName: string;
  bank: string;
  accountNo: string;
  /** Latin spelling of the name as the bank prints it, learned from an earlier confirmed transfer. */
  senderAlias?: string | null;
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

function splitFull(full: string): { firstName: string; lastName: string } {
  const [firstName = "", ...rest] = stripTitle(full).split(/\s+/);
  return { firstName, lastName: rest.join(" ") };
}

type NameVerdict = "match" | "mismatch" | "unknown" | "sounds_alike";

function nameVerdict(identity: SenderIdentity, senderName: string): NameVerdict {
  const identityIsThai = hasThai(`${identity.firstName}${identity.lastName}`);
  if (identityIsThai === hasThai(senderName)) return namesMatch(identity, senderName) ? "match" : "mismatch";

  if (identity.senderAlias) {
    const alias = splitFull(identity.senderAlias);
    if (hasThai(identity.senderAlias) === hasThai(senderName)) {
      return namesMatch({ ...identity, ...alias }, senderName) ? "match" : "mismatch";
    }
  }
  if (identityIsThai && soundsLike(identity.firstName, identity.lastName, stripTitle(senderName)))
    return "sounds_alike";
  return "unknown";
}

export function senderMatches(identity: SenderIdentity, sender: BankSender): boolean {
  const verdict = nameVerdict(identity, sender.name);
  if (verdict === "mismatch") return false;

  const tail = (sender.accountMask ?? "").replace(/\D/g, "");
  const hasTail = tail.length >= 3;
  if (hasTail && !identity.accountNo.endsWith(tail)) return false;

  const hasBank = Boolean(sender.bank) && identity.bank !== "OTHER";
  if (hasBank && resolveBankCode(identity.bank) !== resolveBankCode(sender.bank!)) return false;

  // Different scripts and no learned alias: lean on the account tail, with the sound of the name as a tie-breaker.
  if (verdict === "unknown") return tail.length >= 4 && hasBank;
  return hasTail || hasBank;
}

/** The Latin spelling worth remembering after a confirmed transfer, or null when there is nothing new to learn. */
export function aliasToLearn(identity: SenderIdentity, senderName: string): string | null {
  if (identity.senderAlias) return null;
  const name = stripTitle(senderName);
  if (!name || hasThai(name) || !hasThai(`${identity.firstName}${identity.lastName}`)) return null;
  return name.slice(0, 80);
}
