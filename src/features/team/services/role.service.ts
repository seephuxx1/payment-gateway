import { OWNER_ROLE_NAME, isPermission, type Permission } from "@/config/permissions";
import { isUniqueViolation, query } from "@/shared/db";
import type { RoleRow } from "../models/team.model";

export type RoleError = "duplicate_name" | "not_found" | "protected" | "in_use";

export async function listRoles(merchantId: number): Promise<(RoleRow & { member_count: number })[]> {
  const { rows } = await query<RoleRow & { member_count: number }>(
    `SELECT r.*, (SELECT count(*) FROM merchant_members m WHERE m.role_id = r.id)::int AS member_count
     FROM merchant_roles r WHERE r.merchant_id = $1
     ORDER BY r.is_system DESC, r.id`,
    [merchantId],
  );
  return rows;
}

async function getRole(merchantId: number, id: number): Promise<RoleRow | undefined> {
  const { rows } = await query<RoleRow>("SELECT * FROM merchant_roles WHERE merchant_id = $1 AND id = $2", [
    merchantId,
    id,
  ]);
  return rows[0];
}

function cleanPermissions(values: string[]): Permission[] {
  return [...new Set(values.filter(isPermission))];
}

export async function createRole(
  merchantId: number,
  name: string,
  permissions: string[],
): Promise<{ ok: true; role: RoleRow } | { ok: false; error: RoleError }> {
  try {
    const { rows } = await query<RoleRow>(
      `INSERT INTO merchant_roles (merchant_id, name, permissions, is_system, created_at)
       VALUES ($1, $2, $3, FALSE, $4) RETURNING *`,
      [merchantId, name, cleanPermissions(permissions), Date.now()],
    );
    return { ok: true, role: rows[0] };
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, error: "duplicate_name" };
    throw error;
  }
}

export async function updateRole(
  merchantId: number,
  id: number,
  input: { name?: string; permissions: string[] },
): Promise<{ ok: true } | { ok: false; error: RoleError }> {
  const role = await getRole(merchantId, id);
  if (!role) return { ok: false, error: "not_found" };
  if (role.name === OWNER_ROLE_NAME && role.is_system) return { ok: false, error: "protected" };

  try {
    await query("UPDATE merchant_roles SET name = $1, permissions = $2 WHERE merchant_id = $3 AND id = $4", [
      role.is_system ? role.name : (input.name ?? role.name),
      cleanPermissions(input.permissions),
      merchantId,
      id,
    ]);
    return { ok: true };
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, error: "duplicate_name" };
    throw error;
  }
}

export async function deleteRole(
  merchantId: number,
  id: number,
): Promise<{ ok: true } | { ok: false; error: RoleError }> {
  const role = await getRole(merchantId, id);
  if (!role) return { ok: false, error: "not_found" };
  if (role.is_system) return { ok: false, error: "protected" };
  const used = await query("SELECT 1 FROM merchant_members WHERE role_id = $1 LIMIT 1", [id]);
  if ((used.rowCount ?? 0) > 0) return { ok: false, error: "in_use" };
  await query("DELETE FROM merchant_roles WHERE merchant_id = $1 AND id = $2", [merchantId, id]);
  return { ok: true };
}
