import type { Receiver } from "@/features/receivers/models/receiver.model";
import { formatSatang } from "@/shared/utils/money";
import type { DepositRow, DepositStatus } from "../models/deposit.model";

export interface DepositStatusResponse {
  id: number;
  userId: number;
  externalRef: string | null;
  status: DepositStatus;
  payAmount: string;
  expiresAt: string;
  paidAt: string | null;
  receiverId: number | null;
  payUrl: string | null;
}

export type DepositMatchBy = "amount" | "sender";

export function depositMatchBy(deposit: DepositRow): DepositMatchBy {
  return deposit.match_key ? "sender" : "amount";
}

export interface CreatedDepositResponse {
  id: number;
  externalRef: string | null;
  receiverId: number | null;
  payUrl: string | null;
  matchBy: DepositMatchBy;
  status: DepositStatus;
  payAmount: string;
  expiresAt: string;
  payTo: Receiver;
}

function checkoutUrl(origin: string | null, deposit: Pick<DepositRow, "checkout_token">): string | null {
  return origin && deposit.checkout_token ? `${origin}/pay/${deposit.checkout_token}` : null;
}

export function toDepositStatusResponse(deposit: DepositRow, origin: string | null = null): DepositStatusResponse {
  return {
    id: deposit.id,
    userId: deposit.user_id,
    externalRef: deposit.external_ref,
    status: deposit.status,
    payAmount: formatSatang(deposit.amount_satang),
    expiresAt: new Date(deposit.expires_at).toISOString(),
    paidAt: deposit.paid_at ? new Date(deposit.paid_at).toISOString() : null,
    receiverId: deposit.receiver_id,
    payUrl: checkoutUrl(origin, deposit),
  };
}

export function toCreatedDepositResponse(
  deposit: DepositRow,
  receiver: Receiver,
  origin: string | null = null,
): CreatedDepositResponse {
  return {
    id: deposit.id,
    externalRef: deposit.external_ref,
    receiverId: deposit.receiver_id,
    payUrl: checkoutUrl(origin, deposit),
    matchBy: depositMatchBy(deposit),
    status: deposit.status,
    payAmount: formatSatang(deposit.amount_satang),
    expiresAt: new Date(deposit.expires_at).toISOString(),
    payTo: { bank: receiver.bank, accountNo: receiver.accountNo, accountName: receiver.accountName },
  };
}
