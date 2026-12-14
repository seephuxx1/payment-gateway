import { DIRECT_MATCH_KEY } from "@/config/constants";
import type { DepositRow, DepositStatus } from "../models/deposit.model";

export type DisplayStatus = DepositStatus;

export function displayStatus(deposit: Pick<DepositRow, "status" | "expires_at">, now: number): DisplayStatus {
  return deposit.status === "pending" && deposit.expires_at < now ? "expired" : deposit.status;
}

export const STATUS_LABEL: Record<DepositStatus, string> = {
  paid: "ชำระแล้ว",
  pending: "รอชำระ",
  expired: "หมดอายุ",
  cancelled: "ยกเลิก",
};

export const STATUS_TONE = {
  paid: "green",
  pending: "amber",
  expired: "slate",
  cancelled: "slate",
} as const;

export const MANUAL_MATCH_KEY = "manual";
/** Credit added by staff from a slip the customer sent through chat. */
export const SLIP_MATCH_KEY = "slip";

export function matchMethodLabel(matchKey: string | null): string {
  if (matchKey === null) return "เศษสตางค์";
  if (matchKey === MANUAL_MATCH_KEY) return "ยืนยันโดยทีมงาน";
  if (matchKey === SLIP_MATCH_KEY) return "เติมจากสลิป (LINE)";
  return matchKey === DIRECT_MATCH_KEY ? "โอนตรงจากบัญชีลูกค้า" : "ตรวจผู้โอน";
}

export function referenceOf(depositId: number): string {
  return `DP-${String(depositId).padStart(6, "0")}`;
}
