import { isUniqueViolation, query } from "@/shared/db";
import { hashPassword, verifyPassword } from "@/shared/security/password";
import type { MemberRow, MemberWithRole } from "../models/team.model";

export type MemberError = "duplicate_email" | "not_found" | "protected" | "wrong_password";

const MEMBER_WITH_ROLE = `SELECT m.*, r.name AS role_name, r.permissions AS role_permissions
  FROM merchant_members m JOIN merchant_roles r ON r.id = m.role_id`;

export async function listMembers(merchantId: number): Promise<MemberWithRole[]> {
  const { rows } = await query<MemberWithRole>(`${MEMBER_WITH_ROLE} WHERE m.merchant_id = $1 ORDER BY m.id`, [
    merchantId,
  ]);
  return rows;
}

export async function getMemberWithRole(id: number): Promise<MemberWithRole | undefined> {
  const { rows } = await query<MemberWithRole>(`${MEMBER_WITH_ROLE} WHERE m.id = $1`, [id]);
  return rows[0];
}

export async function findMemberByEmail(email: string): Promise<MemberRow | undefined> {
  const { rows } = await query<MemberRow>("SELECT * FROM merchant_members WHERE email = $1", [email]);
  return rows[0];
}

export async function createMember(
  merchantId: number,
  input: { email: string; name: string; roleId: number; password: string },
): Promise<{ ok: true; member: MemberRow } | { ok: false; error: MemberError }> {
  try {
    const { rows } = await query<MemberRow>(
      `INSERT INTO merchant_members (merchant_id, role_id, email, name, password_hash, created_at)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [merchantId, input.roleId, input.email, input.name, await hashPassword(input.password), Date.now()],
    );
    return { ok: true, member: rows[0] };
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, error: "duplicate_email" };
    throw error;
  }
}

export async function updateMember(
  merchantId: number,
  id: number,
  input: { name?: string; roleId?: number; status?: "active" | "disabled" },
): Promise<{ ok: true } | { ok: false; error: MemberError }> {
  const { rows } = await query<MemberRow>("SELECT * FROM merchant_members WHERE merchant_id = $1 AND id = $2", [
    merchantId,
    id,
  ]);
  const member = rows[0];
  if (!member) return { ok: false, error: "not_found" };
  if (member.is_owner && (input.roleId !== undefined || input.status === "disabled")) {
    return { ok: false, error: "protected" };
  }
  await query(
    `UPDATE merchant_members SET name = COALESCE($3, name), role_id = COALESCE($4, role_id), status = COALESCE($5, status)
     WHERE merchant_id = $1 AND id = $2`,
    [merchantId, id, input.name ?? null, input.roleId ?? null, input.status ?? null],
  );
  return { ok: true };
}

export async function deleteMember(
  merchantId: number,
  id: number,
): Promise<{ ok: true } | { ok: false; error: MemberError }> {
  const { rows } = await query<MemberRow>("SELECT * FROM merchant_members WHERE merchant_id = $1 AND id = $2", [
    merchantId,
    id,
  ]);
  if (!rows[0]) return { ok: false, error: "not_found" };
  if (rows[0].is_owner) return { ok: false, error: "protected" };
  await query("DELETE FROM merchant_members WHERE merchant_id = $1 AND id = $2", [merchantId, id]);
  return { ok: true };
}

export async function resetMemberPassword(merchantId: number, id: number, password: string): Promise<boolean> {
  const result = await query("UPDATE merchant_members SET password_hash = $3 WHERE merchant_id = $1 AND id = $2", [
    merchantId,
    id,
    await hashPassword(password),
  ]);
  return (result.rowCount ?? 0) > 0;
}

export async function changeOwnPassword(
  member: MemberRow,
  currentPassword: string,
  newPassword: string,
): Promise<MemberError | null> {
  if (!(await verifyPassword(currentPassword, member.password_hash))) return "wrong_password";
  await query("UPDATE merchant_members SET password_hash = $1 WHERE id = $2", [
    await hashPassword(newPassword),
    member.id,
  ]);
  return null;
}

export async function touchLogin(id: number): Promise<void> {
  await query("UPDATE merchant_members SET last_login_at = $1 WHERE id = $2", [Date.now(), id]);
}
