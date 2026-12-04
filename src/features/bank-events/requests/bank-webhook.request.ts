export interface BankSender {
  name: string;
  bank: string | null;
  accountMask: string | null;
}

export interface BankWebhookBody {
  eventId?: unknown;
  text?: unknown;
  sender?: unknown;
}

export interface BankEventInput {
  eventId: string;
  text: string;
  sender?: BankSender;
}
