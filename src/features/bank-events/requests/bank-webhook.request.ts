export interface BankWebhookBody {
  eventId?: unknown;
  text?: unknown;
}

export interface BankEventInput {
  eventId: string;
  text: string;
}
