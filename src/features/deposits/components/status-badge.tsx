import { Badge } from "@/shared/ui/panel";
import { STATUS_LABEL, STATUS_TONE, displayStatus } from "../constants/deposit-display";
import type { DepositRow } from "../models/deposit.model";

export function DepositStatusBadge({
  deposit,
  now,
}: {
  deposit: Pick<DepositRow, "status" | "expires_at">;
  now: number;
}) {
  const status = displayStatus(deposit, now);
  return <Badge tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Badge>;
}
