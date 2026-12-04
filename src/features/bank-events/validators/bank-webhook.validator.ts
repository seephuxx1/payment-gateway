import type { BankEventInput, BankWebhookBody } from "../requests/bank-webhook.request";

const MAX_EVENT_ID_LENGTH = 200;
const MAX_TEXT_LENGTH = 1000;

export type BankWebhookValidation = { ok: true; value: BankEventInput } | { ok: false; error: string };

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
  return { ok: true, value: { eventId: body.eventId, text: body.text } };
}
