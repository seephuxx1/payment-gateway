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
  /** When the bank message was created (ms). Lets late-read messages match the deposit that was open at that time. */
  occurredAt?: number;
  sender?: BankSender;
  recipient?: BankSender;
}
