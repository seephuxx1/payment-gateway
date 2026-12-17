import { requireAccess } from "@/features/auth/services/merchant-session.service";
import { OWNER_ROLE_NAME } from "@/config/permissions";
import { PageTitle } from "@/shared/ui/panel";
import { listMembers } from "../services/member.service";
import { listRoles } from "../services/role.service";
import { TeamManager } from "./team-manager";

export async function TeamView() {
  const access = await requireAccess();
  const [members, roles] = await Promise.all([listMembers(access.merchant.id), listRoles(access.merchant.id)]);

  return (
    <>
      <PageTitle title="ทีมและบทบาท" subtitle="เพิ่มสมาชิก กำหนดสิทธิ์ตามบทบาท สิทธิ์ถูกบังคับใช้จริงทั้งหน้าเว็บและการทำรายการ" />
      <div className="w-full">
        <TeamManager
          canManage={access.can("team.manage")}
          members={members.map((member) => ({
            id: member.id,
            name: member.name,
            email: member.email,
            roleId: member.role_id,
            roleName: member.role_name,
            isOwner: member.is_owner,
            status: member.status,
            lastLoginAt: member.last_login_at,
            isSelf: member.id === access.member.id,
            twoFactor: Boolean(member.totp_enabled_at),
          }))}
          roles={roles.map((role) => ({
            id: role.id,
            name: role.name,
            permissions: role.permissions,
            isSystem: role.is_system,
            isOwnerRole: role.is_system && role.name === OWNER_ROLE_NAME,
            memberCount: role.member_count,
          }))}
        />
      </div>
    </>
  );
}
