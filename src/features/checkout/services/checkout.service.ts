import { query } from "@/shared/db";
import type { DepositRow } from "@/features/deposits/models/deposit.model";

export interface CheckoutData {
  token: string;
  merchantName: string;
  status: "pending" | "paid" | "expired" | "cancelled";
  matchBy: "amount" | "sender";
  amountSatang: number;
  expiresAt: number;
  paidAt: number | null;
  returnUrl: string | null;
  receiver: { label: string; bank: string; accountNo: string; accountName: string } | null;
  payer: { name: string; bank: string; accountTail: string } | null;
}

interface Row extends DepositRow {
  merchant_name: string;
  merchant_status: string;
  r_label: string | null;
  r_bank: string | null;
  r_account_no: string | null;
  r_account_name: string | null;
  u_first: string;
  u_last: string;
  u_bank: string;
  u_account_no: string;
}

export async function getCheckout(token: string): Promise<CheckoutData | null> {
  if (!/^[\w-]{10,64}$/.test(token)) return null;
  await query(
    "UPDATE deposits SET status = 'expired' WHERE checkout_token = $1 AND status = 'pending' AND expires_at < $2",
    [token, Date.now()],
  );
  const { rows } = await query<Row>(
    `SELECT d.*, m.name AS merchant_name, m.status AS merchant_status,
            r.label AS r_label, r.bank AS r_bank, r.account_no AS r_account_no, r.account_name AS r_account_name,
            u.first_name AS u_first, u.last_name AS u_last, u.bank AS u_bank, u.account_no AS u_account_no
     FROM deposits d
     JOIN merchants m ON m.id = d.merchant_id
     JOIN users u ON u.id = d.user_id
     LEFT JOIN receiver_accounts r ON r.id = d.receiver_id
     WHERE d.checkout_token = $1`,
    [token],
  );
  const row = rows[0];
  if (!row || row.merchant_status !== "active") return null;

  return {
    token,
    merchantName: row.merchant_name,
    status: row.status,
    matchBy: row.match_key && row.match_key !== "manual" ? "sender" : "amount",
    amountSatang: row.amount_satang,
    expiresAt: row.expires_at,
    paidAt: row.paid_at,
    returnUrl: row.return_url,
    receiver: row.r_bank
      ? {
          label: row.r_label ?? "",
          bank: row.r_bank,
          accountNo: row.r_account_no ?? "",
          accountName: row.r_account_name ?? "",
        }
      : null,
    payer: { name: `${row.u_first} ${row.u_last}`, bank: row.u_bank, accountTail: row.u_account_no.slice(-4) },
  };
}
