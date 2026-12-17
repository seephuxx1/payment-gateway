import { OWNER_ROLE_NAME } from "@/config/permissions";
import { seedSystemRoles } from "@/shared/db/system-roles";
import { isUniqueViolation, query, transaction } from "@/shared/db";
import { hashPassword } from "@/shared/security/password";
import { randomToken } from "@/shared/security/crypto";
import type { CreateMerchantResult, MerchantRow } from "../models/merchant.model";

const WEBHOOK_SECRET_PREFIX = "whs_";

export const newWebhookSecret = () => `${WEBHOOK_SECRET_PREFIX}${randomToken(24)}`;

export async function createMerchant(input: {
  name: string;
  slug: string;
  email: string;
  password: string;
}): Promise<CreateMerchantResult & { memberId?: number }> {
  const passwordHash = await hashPassword(input.password);

  try {
    return await transaction(async (client) => {
      const created = await client.query<MerchantRow>(
        `INSERT INTO merchants (slug, name, email, password_hash, webhook_secret, status, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
        [input.slug, input.name, input.email, passwordHash, newWebhookSecret(), "active", Date.now()],
      );
      const merchant = created.rows[0];

      const roleIds = await seedSystemRoles(client, merchant.id);
      const member = await client.query<{ id: number }>(
        `INSERT INTO merchant_members (merchant_id, role_id, email, name, password_hash, is_owner, created_at)
         VALUES ($1, $2, $3, $4, $5, TRUE, $6) RETURNING id`,
        [merchant.id, roleIds.get(OWNER_ROLE_NAME), input.email, input.name, passwordHash, Date.now()],
      );
      return { ok: true as const, merchant, memberId: member.rows[0].id };
    });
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

export async function updateMerchantName(id: number, name: string): Promise<void> {
  await query("UPDATE merchants SET name = $1 WHERE id = $2", [name, id]);
}

export async function rotateWebhookSecret(id: number): Promise<string> {
  const secret = newWebhookSecret();
  await query("UPDATE merchants SET webhook_secret = $1 WHERE id = $2", [secret, id]);
  return secret;
}

export async function updateMerchantWithdrawSettings(
  id: number,
  s: { enabled: boolean; feeBps: number; feeFixedSatang: number; min: number; max: number },
): Promise<void> {
  await query(
    `UPDATE merchants SET withdraw_enabled = $1, withdraw_fee_bps = $2, withdraw_fee_fixed_satang = $3,
            min_withdraw_satang = $4, max_withdraw_satang = $5 WHERE id = $6`,
    [s.enabled, s.feeBps, s.feeFixedSatang, s.min, s.max, id],
  );
}

export async function updateAdminIps(id: number, ips: string[]): Promise<void> {
  await query("UPDATE merchants SET admin_allowed_ips = $1 WHERE id = $2", [ips, id]);
}

export async function updateMerchantDepositLimits(id: number, minSatang: number, maxSatang: number): Promise<void> {
  await query("UPDATE merchants SET min_deposit_satang = $1, max_deposit_satang = $2 WHERE id = $3", [
    minSatang,
    maxSatang,
    id,
  ]);
}
