"use server";

import { revalidatePath } from "next/cache";
import { ROUTES } from "@/config/constants";
import { isPermission } from "@/config/permissions";
import { recordAudit } from "@/features/audit";
import { requireAccess } from "@/features/auth/services/merchant-session.service";
import { clearTwoFactor } from "@/features/auth/services/two-factor.service";
import { randomToken } from "@/shared/security/crypto";
import { validateMemberInput, validateRoleName } from "../validators/team.validator";
import { createMember, deleteMember, resetMemberPassword, updateMember } from "../services/member.service";
import { createRole, deleteRole, updateRole, type RoleError } from "../services/role.service";

export type TeamActionResult = { ok: true; secret?: string } | { ok: false; error: string };

const ROLE_ERRORS: Record<RoleError, string> = {
  duplicate_name: "มีบทบาทชื่อนี้แล้ว",
  not_found: "ไม่พบบทบาท",
  protected: "บทบาทนี้แก้ไขหรือลบไม่ได้",
  in_use: "ยังมีสมาชิกใช้บทบาทนี้อยู่ ย้ายสมาชิกก่อนลบ",
};

const tempPassword = () => `Pg-${randomToken(9)}`;

export async function addMemberAction(formData: FormData): Promise<TeamActionResult> {
  const access = await requireAccess("team.manage");
  const input = {
    name: String(formData.get("name") ?? ""),
    email: String(formData.get("email") ?? "")
      .trim()
      .toLowerCase(),
  };
  const roleId = Number(formData.get("roleId"));
  const invalid = validateMemberInput(input);
  if (invalid) return { ok: false, error: invalid };
  if (!Number.isInteger(roleId)) return { ok: false, error: "กรุณาเลือกบทบาท" };

  const password = tempPassword();
  const result = await createMember(access.merchant.id, { ...input, name: input.name.trim(), roleId, password });
  if (!result.ok) return { ok: false, error: "อีเมลนี้ถูกใช้แล้ว" };

  await recordAudit({
    merchantId: access.merchant.id,
    actor: access.actor,
    action: "team.member_added",
    summary: `เพิ่มสมาชิกทีม ${input.name.trim()} (${input.email})`,
    targetType: "member",
    targetId: result.member.id,
  });
  revalidatePath(ROUTES.adminTeam);
  return { ok: true, secret: password };
}

export async function updateMemberAction(
  id: number,
  roleId: number,
  status: "active" | "disabled",
): Promise<TeamActionResult> {
  const access = await requireAccess("team.manage");
  const result = await updateMember(access.merchant.id, id, { roleId, status });
  if (!result.ok)
    return { ok: false, error: result.error === "protected" ? "เจ้าของร้านเปลี่ยนบทบาทหรือปิดใช้งานไม่ได้" : "ไม่พบสมาชิก" };
  await recordAudit({
    merchantId: access.merchant.id,
    actor: access.actor,
    action: "team.member_updated",
    summary: `แก้ไขสมาชิกทีม #${id} (บทบาท #${roleId}, ${status === "active" ? "เปิดใช้งาน" : "ปิดใช้งาน"})`,
    targetType: "member",
    targetId: id,
  });
  revalidatePath(ROUTES.adminTeam);
  return { ok: true };
}

export async function resetMemberPasswordAction(id: number): Promise<TeamActionResult> {
  const access = await requireAccess("team.manage");
  const password = tempPassword();
  if (!(await resetMemberPassword(access.merchant.id, id, password))) return { ok: false, error: "ไม่พบสมาชิก" };
  await recordAudit({
    merchantId: access.merchant.id,
    actor: access.actor,
    action: "team.password_reset",
    summary: `รีเซ็ตรหัสผ่านสมาชิกทีม #${id}`,
    targetType: "member",
    targetId: id,
  });
  return { ok: true, secret: password };
}

export async function resetMemberTwoFactorAction(id: number): Promise<TeamActionResult> {
  const access = await requireAccess("team.manage");
  if (!(await clearTwoFactor(id, access.merchant.id))) return { ok: false, error: "ไม่พบสมาชิก" };
  await recordAudit({
    merchantId: access.merchant.id,
    actor: access.actor,
    action: "team.2fa_reset",
    summary: `รีเซ็ต 2FA สมาชิกทีม #${id}`,
    targetType: "member",
    targetId: id,
  });
  revalidatePath(ROUTES.adminTeam);
  return { ok: true };
}

export async function removeMemberAction(id: number): Promise<TeamActionResult> {
  const access = await requireAccess("team.manage");
  if (id === access.member.id) return { ok: false, error: "ลบตัวเองไม่ได้" };
  const result = await deleteMember(access.merchant.id, id);
  if (!result.ok) return { ok: false, error: result.error === "protected" ? "ลบเจ้าของร้านไม่ได้" : "ไม่พบสมาชิก" };
  await recordAudit({
    merchantId: access.merchant.id,
    actor: access.actor,
    action: "team.member_removed",
    summary: `ลบสมาชิกทีม #${id}`,
    targetType: "member",
    targetId: id,
  });
  revalidatePath(ROUTES.adminTeam);
  return { ok: true };
}

export async function saveRoleAction(
  id: number | null,
  name: string,
  permissions: string[],
): Promise<TeamActionResult> {
  const access = await requireAccess("team.manage");
  const perms = permissions.filter(isPermission);
  if (id === null) {
    const invalid = validateRoleName(name);
    if (invalid) return { ok: false, error: invalid };
    const result = await createRole(access.merchant.id, name.trim(), perms);
    if (!result.ok) return { ok: false, error: ROLE_ERRORS[result.error] };
    await recordAudit({
      merchantId: access.merchant.id,
      actor: access.actor,
      action: "team.role_created",
      summary: `สร้างบทบาท ${name.trim()} (${perms.length} สิทธิ์)`,
      targetType: "role",
      targetId: result.role.id,
    });
  } else {
    const result = await updateRole(access.merchant.id, id, { name: name.trim(), permissions: perms });
    if (!result.ok) return { ok: false, error: ROLE_ERRORS[result.error] };
    await recordAudit({
      merchantId: access.merchant.id,
      actor: access.actor,
      action: "team.role_updated",
      summary: `แก้สิทธิ์บทบาท #${id} (${perms.length} สิทธิ์)`,
      targetType: "role",
      targetId: id,
    });
  }
  revalidatePath(ROUTES.adminTeam);
  return { ok: true };
}

export async function deleteRoleAction(id: number): Promise<TeamActionResult> {
  const access = await requireAccess("team.manage");
  const result = await deleteRole(access.merchant.id, id);
  if (!result.ok) return { ok: false, error: ROLE_ERRORS[result.error] };
  await recordAudit({
    merchantId: access.merchant.id,
    actor: access.actor,
    action: "team.role_deleted",
    summary: `ลบบทบาท #${id}`,
    targetType: "role",
    targetId: id,
  });
  revalidatePath(ROUTES.adminTeam);
  return { ok: true };
}
