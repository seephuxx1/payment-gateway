export interface CreateDepositBody {
  userId?: unknown;
  amountBaht?: unknown;
  externalRef?: unknown;
  callbackUrl?: unknown;
}

export interface CreateDepositOptions {
  externalRef: string | null;
  callbackUrl: string | null;
}
