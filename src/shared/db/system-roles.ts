import type { PoolClient } from "pg";
import { SYSTEM_ROLES } from "@/config/permissions";

/** Creates (or refreshes) the built-in roles of one merchant and returns their ids by name. */
export async function seedSystemRoles(
  client: Pick<PoolClient, "query">,
  merchantId: number,
): Promise<Map<string, number>> {
  const ids = new Map<string, number>();
  for (const role of SYSTEM_ROLES) {
    const { rows } = await client.query<{ id: number }>(
      `INSERT INTO merchant_roles (merchant_id, name, permissions, is_system, created_at)
       VALUES ($1, $2, $3, TRUE, $4)
       ON CONFLICT (merchant_id, name) DO UPDATE SET permissions = EXCLUDED.permissions, is_system = TRUE
       RETURNING id`,
      [merchantId, role.name, role.permissions, Date.now()],
    );
    ids.set(role.name, rows[0].id);
  }
  return ids;
}
