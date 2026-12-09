import type { BankEventInput, BankSender, BankWebhookBody } from "../requests/bank-webhook.request";

const MAX_EVENT_ID_LENGTH = 200;
const MAX_TEXT_LENGTH = 1000;

export type BankWebhookValidation = { ok: true; value: BankEventInput } | { ok: false; error: string };

function readSender(value: unknown): BankSender | null | "invalid" {
  if (value === undefined || value === null) return null;
  if (typeof value !== "object") return "invalid";
  const { name, bank, accountMask } = value as Record<string, unknown>;
  if (typeof name !== "string" || !name.trim() || name.length > 200) return "invalid";
  if (bank !== undefined && bank !== null && (typeof bank !== "string" || bank.length > 40)) return "invalid";
  if (
    accountMask !== undefined &&
    accountMask !== null &&
    (typeof accountMask !== "string" || accountMask.length > 40)
  ) {
    return "invalid";
  }
  return {
    name: name.trim(),
    bank: typeof bank === "string" ? bank.trim() : null,
    accountMask: typeof accountMask === "string" ? accountMask.trim() : null,
  };
}

const MAX_EVENT_AGE_MS = 7 * 86_400_000;
const MAX_CLOCK_AHEAD_MS = 2 * 60_000;

/** Optional time the bank message was written: epoch milliseconds or an ISO 8601 string, within the last 7 days. */
function readOccurredAt(value: unknown): number | null | "invalid" {
  if (value === undefined || value === null) return null;
  const ms = typeof value === "number" ? value : typeof value === "string" ? Date.parse(value) : NaN;
  const now = Date.now();
  return Number.isFinite(ms) && ms >= now - MAX_EVENT_AGE_MS && ms <= now + MAX_CLOCK_AHEAD_MS
    ? Math.round(ms)
    : "invalid";
}

export function validateBankWebhook(raw: string): BankWebhookValidation {
  let body: BankWebhookBody;
  try {
    body = JSON.parse(raw);
  } catch {
    return { ok: false, error: "invalid_json" };
  }
  if (
    typeof body.eventId !== "string" ||
    !body.eventId ||
    body.eventId.length > MAX_EVENT_ID_LENGTH ||
    typeof body.text !== "string" ||
    body.text.length > MAX_TEXT_LENGTH
  ) {
    return { ok: false, error: "invalid_payload" };
  }

  const occurredAt = readOccurredAt(body.occurredAt);
  if (occurredAt === "invalid") return { ok: false, error: "invalid_payload" };

  const sender = readSender(body.sender);
  const recipient = readSender(body.recipient);
  if (sender === "invalid" || recipient === "invalid") return { ok: false, error: "invalid_payload" };

  return {
    ok: true,
    value: {
      eventId: body.eventId,
      text: body.text,
      ...(occurredAt ? { occurredAt } : {}),
      ...(sender ? { sender } : {}),
      ...(recipient ? { recipient } : {}),
    },
  };
}
