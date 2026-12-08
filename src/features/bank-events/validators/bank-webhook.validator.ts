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

  const sender = readSender(body.sender);
  const recipient = readSender(body.recipient);
  if (sender === "invalid" || recipient === "invalid") return { ok: false, error: "invalid_payload" };

  return {
    ok: true,
    value: {
      eventId: body.eventId,
      text: body.text,
      ...(sender ? { sender } : {}),
      ...(recipient ? { recipient } : {}),
    },
  };
}
