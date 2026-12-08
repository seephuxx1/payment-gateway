import { isUniqueViolation, query } from "@/shared/db";
import { hashPassword, verifyPassword } from "@/shared/security/password";
import { randomToken } from "@/shared/security/crypto";
import type {
  ChangePasswordError,
  CreateMerchantResult,
  MerchantRow,
  MerchantStatus,
  MerchantSummary,
} from "../models/merchant.model";

const WEBHOOK_SECRET_PREFIX = "whs_";

export const newWebhookSecret = () => `${WEBHOOK_SECRET_PREFIX}${randomToken(24)}`;

export async function createMerchant(input: {
  name: string;
  slug: string;
  email: string;
  password: string;
}): Promise<CreateMerchantResult> {
  try {
    const { rows } = await query<MerchantRow>(
      `INSERT INTO merchants (slug, name, email, password_hash, webhook_secret, created_at)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [input.slug, input.name, input.email, await hashPassword(input.password), newWebhookSecret(), Date.now()],
    );
    return { ok: true, merchant: rows[0] };
  } catch (error) {
    if (isUniqueViolation(error)) {
      const constraint = (error as { constraint?: string }).constraint ?? "";
      return { ok: false, error: constraint.includes("slug") ? "duplicate_slug" : "duplicate_email" };
    }
    throw error;
  }
}

export async function getMerchant(id: number): Promise<MerchantRow | undefined> {
  const { rows } = await query<MerchantRow>("SELECT * FROM merchants WHERE id = $1", [id]);
  return rows[0];
}

export async function getMerchantBySlug(slug: string): Promise<MerchantRow | undefined> {
  const { rows } = await query<MerchantRow>("SELECT * FROM merchants WHERE slug = $1", [slug]);
  return rows[0];
}

export async function findMerchantByEmail(email: string): Promise<MerchantRow | undefined> {
  const { rows } = await query<MerchantRow>("SELECT * FROM merchants WHERE email = $1", [email]);
  return rows[0];
}

export async function updateMerchantName(id: number, name: string): Promise<void> {
  await query("UPDATE merchants SET name = $1 WHERE id = $2", [name, id]);
}

export async function changeMerchantPassword(
  merchant: MerchantRow,
  currentPassword: string,
  newPassword: string,
): Promise<ChangePasswordError | null> {
  if (!(await verifyPassword(currentPassword, merchant.password_hash))) return "wrong_password";
  await query("UPDATE merchants SET password_hash = $1 WHERE id = $2", [await hashPassword(newPassword), merchant.id]);
  return null;
}

export async function rotateWebhookSecret(id: number): Promise<string> {
  const secret = newWebhookSecret();
  await query("UPDATE merchants SET webhook_secret = $1 WHERE id = $2", [secret, id]);
  return secret;
}

export async function setMerchantStatus(id: number, status: MerchantStatus): Promise<void> {
  await query("UPDATE merchants SET status = $1 WHERE id = $2", [status, id]);
}

export async function listActiveMerchantIds(): Promise<number[]> {
  const { rows } = await query<{ id: number }>("SELECT id FROM merchants WHERE status = 'active' ORDER BY id");
  return rows.map((row) => row.id);
}

export async function listMerchantSummaries(): Promise<MerchantSummary[]> {
  const { rows } = await query<MerchantSummary>(
    `SELECT m.id, m.slug, m.name, m.email, m.status, m.created_at,
            (SELECT count(*) FROM users u WHERE u.merchant_id = m.id)                         AS customers,
            (SELECT count(*) FROM deposits d WHERE d.merchant_id = m.id AND d.status = 'paid') AS paid_count,
            (SELECT COALESCE(sum(d.amount_satang), 0)::bigint FROM deposits d
               WHERE d.merchant_id = m.id AND d.status = 'paid')                              AS paid_sum,
            r.bank AS receiver_bank, r.account_no AS receiver_account_no,
            c.state AS line_state, c.last_poll_at AS line_last_poll_at
     FROM merchants m
     LEFT JOIN merchant_receivers r ON r.merchant_id = m.id
     LEFT JOIN merchant_line_connections c ON c.merchant_id = m.id
     ORDER BY m.id`,
  );
  return rows;
}
