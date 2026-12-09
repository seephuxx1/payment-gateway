import type { DepositStatus } from "@/features/deposits";
import type { SlipData } from "@/features/slips/models/slip.model";
import type { DepositInfo } from "../models/wallet.model";

export type CreateDepositActionResult = { ok: true; deposit: DepositInfo } | { ok: false; error: string };

export type PollDepositActionResult =
  { ok: true; status: DepositStatus; balanceSatang: number; slip: SlipData | null } | { ok: false };

export type CancelDepositActionResult = { ok: true } | { ok: false; error: string };

export interface SimulateTransferResult {
  message: string;
}

export type PollTopupActionResult =
  | {
      ok: true;
      balanceSatang: number;
      latest: { id: number; amountSatang: number; paidAt: number; slip: SlipData | null } | null;
    }
  | { ok: false };

export type WithdrawActionResult = { ok: true } | { ok: false; error: string };
