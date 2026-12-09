import { signSession } from "@/shared/security/signature";
import { query } from "@/shared/db";
import { referenceOf } from "@/features/deposits/constants/deposit-display";
import type { SlipData } from "../models/slip.model";

/** Short code derived from the money facts, so a slip cannot be edited without the code stopping to fit. */
export function verifyCodeFor(parts: {
  merchantId: number;
  depositId: number;
  amountSatang: number;
  paidAt: number;
}): string {
  const digest = signSession(`slip:${parts.merchantId}:${parts.depositId}:${parts.amountSatang}:${parts.paidAt}`);
  const code = digest.slice(0, 12).toUpperCase();
  return `${code.slice(0, 4)}-${code.slice(4, 8)}-${code.slice(8, 12)}`;
}

interface SlipRow {
  id: number;
  merchant_id: number;
  amount_satang: number;
  platform_fee_satang: number;
  paid_at: number;
  external_ref: string | null;
  shop_name: string;
  first_name: string;
  last_name: string;
  bank: string;
  account_no: string;
  receiver_bank: string | null;
  receiver_account_no: string | null;
  receiver_account_name: string | null;
}

const SLIP_SELECT = `
  SELECT d.id, d.merchant_id, d.amount_satang, d.platform_fee_satang, d.paid_at, d.external_ref,
         m.name AS shop_name, u.first_name, u.last_name, u.bank, u.account_no,
         r.bank AS receiver_bank, r.account_no AS receiver_account_no, r.account_name AS receiver_account_name
  FROM deposits d
  JOIN merchants m ON m.id = d.merchant_id
  JOIN users u ON u.id = d.user_id
  LEFT JOIN receiver_accounts r ON r.id = d.receiver_id
  WHERE d.status = 'paid' AND d.paid_at IS NOT NULL`;

function toSlip(row: SlipRow): SlipData {
  const paidAt = Number(row.paid_at);
  const amountSatang = Number(row.amount_satang);
  return {
    shopName: row.shop_name,
    amountSatang,
    // The shop's platform fee is billed to the shop, not shown on the customer's slip.
    feeSatang: 0,
    paidAt,
    reference: referenceOf(row.id),
    memo: row.external_ref ? `อ้างอิง ${row.external_ref}` : "",
    from: { name: `${row.first_name} ${row.last_name}`.trim(), bank: row.bank, accountNo: row.account_no },
    to: {
      name: row.receiver_account_name ?? row.shop_name,
      bank: row.receiver_bank ?? "OTHER",
      accountNo: row.receiver_account_no ?? "",
    },
    verifyCode: verifyCodeFor({ merchantId: row.merchant_id, depositId: row.id, amountSatang, paidAt }),
  };
}

/** Slip for a paid deposit, for staff of that shop. */
export async function getSlipForDeposit(merchantId: number, depositId: number): Promise<SlipData | null> {
  const { rows } = await query<SlipRow>(`${SLIP_SELECT} AND d.merchant_id = $1 AND d.id = $2`, [merchantId, depositId]);
  return rows[0] ? toSlip(rows[0]) : null;
}

/** Slip for a paid deposit by its checkout token: the link a shop can hand to a customer. */
export async function getSlipByToken(token: string): Promise<SlipData | null> {
  if (!/^[\w-]{10,64}$/.test(token)) return null;
  const { rows } = await query<SlipRow>(`${SLIP_SELECT} AND d.checkout_token = $1`, [token]);
  return rows[0] ? toSlip(rows[0]) : null;
}

/** Latest paid deposits, used to pre-fill the slip studio. */
export async function listRecentSlips(merchantId: number, limit = 12): Promise<{ id: number; slip: SlipData }[]> {
  const { rows } = await query<SlipRow>(
    `${SLIP_SELECT} AND d.merchant_id = $1 ORDER BY d.paid_at DESC LIMIT ${limit}`,
    [merchantId],
  );
  return rows.map((row) => ({ id: row.id, slip: toSlip(row) }));
}
