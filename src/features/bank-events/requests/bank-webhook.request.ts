export interface BankSender {
  name: string;
  bank: string | null;
  accountMask: string | null;
}

export interface BankWebhookBody {
  eventId?: unknown;
  text?: unknown;
  sender?: unknown;
  recipient?: unknown;
  receiverId?: unknown;
  occurredAt?: unknown;
}

export interface BankEventInput {
  eventId: string;
  text: string;
  occurredAt?: number;
  sender?: BankSender;
  recipient?: BankSender;
}
