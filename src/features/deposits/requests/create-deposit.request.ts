export interface CreateDepositBody {
  userId?: unknown;
  amountBaht?: unknown;
  externalRef?: unknown;
  callbackUrl?: unknown;
  returnUrl?: unknown;
  receiverId?: unknown;
  memo?: unknown;
}

export interface CreateDepositOptions {
  externalRef: string | null;
  callbackUrl: string | null;
  returnUrl?: string | null;
  receiverId?: number | null;
  memo?: string | null;
}
