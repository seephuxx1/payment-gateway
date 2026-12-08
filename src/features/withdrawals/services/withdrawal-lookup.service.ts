import { query } from "@/shared/db";

export async function hasApprovedWithdrawals(merchantId: number): Promise<boolean> {
  const { rowCount } = await query("SELECT 1 FROM withdrawals WHERE merchant_id = $1 AND status = 'approved' LIMIT 1", [
    merchantId,
  ]);
  return (rowCount ?? 0) > 0;
}
