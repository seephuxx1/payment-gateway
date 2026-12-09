import { OWNER_ROLE_NAME } from "@/config/permissions";
import { seedSystemRoles } from "@/shared/db/system-roles";
import { isUniqueViolation, query, transaction } from "@/shared/db";
import { hashPassword } from "@/shared/security/password";
import { randomToken } from "@/shared/security/crypto";
import { isMerchantApprovalRequired } from "../../platform/services/platform-settings.service";
import type {
  CreateMerchantResult,
  MerchantRow,
  MerchantStatus,
  MerchantSummary,
  SlipMode,
} from "../models/merchant.model";

const WEBHOOK_SECRET_PREFIX = "whs_";

const newWebhookSecret = () => `${WEBHOOK_SECRET_PREFIX}${randomToken(24)}`;

export async function createMerchant(input: {
  name: string;
  slug: string;
  email: string;
  password: string;
}): Promise<CreateMerchantResult & { memberId?: number }> {
  const passwordHash = await hashPassword(input.password);
  const status = (await isMerchantApprovalRequired()) ? "pending" : "active";

  try {
    return await transaction(async (client) => {
      const created = await client.query<MerchantRow>(
        `INSERT INTO merchants (slug, name, email, password_hash, webhook_secret, status, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
        [input.slug, input.name, input.email, passwordHash, newWebhookSecret(), status, Date.now()],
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

export async function setMerchantStatus(id: number, status: MerchantStatus): Promise<void> {
  await query("UPDATE merchants SET status = $1 WHERE id = $2", [status, id]);
}

export async function listMerchantSummaries(): Promise<MerchantSummary[]> {
  const { rows } = await query<MerchantSummary>(
    `SELECT m.id, m.slug, m.name, m.email, m.status, m.created_at,
            (SELECT count(*) FROM users u WHERE u.merchant_id = m.id)                         AS customers,
            (SELECT count(*) FROM deposits d WHERE d.merchant_id = m.id AND d.status = 'paid') AS paid_count,
            (SELECT COALESCE(sum(d.amount_satang), 0)::bigint FROM deposits d
               WHERE d.merchant_id = m.id AND d.status = 'paid')                              AS paid_sum,
            (SELECT count(*) FROM receiver_accounts r WHERE r.merchant_id = m.id)             AS receiver_count,
            (SELECT count(*) FROM receiver_connections c WHERE c.merchant_id = m.id AND c.state = 'ok') AS line_ok_count,
            (SELECT count(*) FROM receiver_connections c
               WHERE c.merchant_id = m.id AND c.state <> 'ok')                                AS line_bad_count,
            (SELECT COALESCE(sum(d.platform_fee_satang), 0)::bigint FROM deposits d
               WHERE d.merchant_id = m.id AND d.status = 'paid')                              AS fee_sum,
            m.agent_id, m.fee_bps, m.fee_fixed_satang, m.min_deposit_satang, m.max_deposit_satang
     FROM merchants m
     ORDER BY m.id`,
  );
  return rows;
}

export async function updateMerchantSlipMode(id: number, mode: SlipMode): Promise<void> {
  await query("UPDATE merchants SET slip_mode = $1 WHERE id = $2", [mode, id]);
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
