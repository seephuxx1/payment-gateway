import type { DepositStatus } from "@/features/deposits";
import type { DepositInfo } from "../models/wallet.model";

export type CreateDepositActionResult = { ok: true; deposit: DepositInfo } | { ok: false; error: string };

export type PollDepositActionResult = { ok: true; status: DepositStatus; balanceSatang: number } | { ok: false };

export interface SimulateTransferResult {
  message: string;
}
