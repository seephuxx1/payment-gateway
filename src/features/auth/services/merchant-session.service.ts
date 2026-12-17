import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { MERCHANT_COOKIE_NAME, MERCHANT_SESSION_TTL_MS, ROUTES } from "@/config/constants";
import { env } from "@/config/env";
import { ALL_PERMISSIONS, OWNER_ROLE_NAME, type Permission } from "@/config/permissions";
import type { AuditActor } from "@/features/audit";
import { getMerchant, type MerchantRow } from "@/features/merchants";
import type { MemberRow } from "@/features/team/models/team.model";
import { getMemberWithRole } from "@/features/team/services/member.service";
import { clientIp, ipAllowed } from "@/shared/security/client-ip";
import { safeEqual, signSession } from "@/shared/security/signature";

export async function setMerchantSession(memberId: number): Promise<void> {
  const payload = `${memberId}.${Date.now() + MERCHANT_SESSION_TTL_MS}`;
  (await cookies()).set(MERCHANT_COOKIE_NAME, `${payload}.${signSession(payload)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.isProduction,
    path: "/",
    maxAge: MERCHANT_SESSION_TTL_MS / 1000,
  });
}

export async function clearMerchantSession(): Promise<void> {
  (await cookies()).delete(MERCHANT_COOKIE_NAME);
}

export interface Access {
  merchant: MerchantRow;
  member: MemberRow;
  roleName: string;
  permissions: ReadonlySet<Permission>;
  can: (permission: Permission) => boolean;
  actor: AuditActor;
}

async function readMemberId(): Promise<number | null> {
  const value = (await cookies()).get(MERCHANT_COOKIE_NAME)?.value;
  await connection();
  if (!value) return null;
  const [id, expiry, signature] = value.split(".");
  if (!id || !expiry || !signature || !/^\d+$/.test(id) || !/^\d+$/.test(expiry)) return null;
  if (Number(expiry) <= Date.now() || !safeEqual(signature, signSession(`${id}.${expiry}`))) return null;
  return Number(id);
}

export async function getAccess(options: { allowPending?: boolean } = {}): Promise<Access | null> {
  const memberId = await readMemberId();
  if (memberId === null) return null;

  const member = await getMemberWithRole(memberId);
  if (!member || member.status !== "active") return null;
  const merchant = await getMerchant(member.merchant_id);
  if (!merchant) return null;
  const allowed = merchant.status === "active" || (options.allowPending === true && merchant.status === "pending");
  if (!allowed) return null;
  // When the shop limits the back office to some addresses, a session from anywhere else is not a session.
  if (merchant.admin_allowed_ips?.length && !ipAllowed(clientIp(await headers()), merchant.admin_allowed_ips))
    return null;

  const permissions = new Set<Permission>(
    member.is_owner && member.role_name === OWNER_ROLE_NAME
      ? ALL_PERMISSIONS
      : (member.role_permissions.filter((key) => (ALL_PERMISSIONS as string[]).includes(key)) as Permission[]),
  );
  const roleName = member.role_name;
  const base: MemberRow = {
    id: member.id,
    merchant_id: member.merchant_id,
    role_id: member.role_id,
    email: member.email,
    name: member.name,
    password_hash: member.password_hash,
    is_owner: member.is_owner,
    status: member.status,
    created_at: member.created_at,
    last_login_at: member.last_login_at,
    totp_secret: null,
    totp_enabled_at: member.totp_enabled_at,
    totp_last_step: 0,
    recovery_hashes: member.recovery_hashes,
  };
  return {
    merchant,
    member: base,
    roleName,
    permissions,
    can: (permission) => permissions.has(permission),
    actor: { type: "member", id: member.id, name: member.name },
  };
}

export async function requireAccess(
  permission?: Permission,
  options: { allowPending?: boolean } = {},
): Promise<Access> {
  const access = await getAccess(options);
  if (!access) redirect(ROUTES.adminLogin);
  if (permission && !access.can(permission)) redirect(`${ROUTES.admin}?forbidden=${permission}`);
  return access;
}

export async function getMerchantSession(): Promise<MerchantRow | null> {
  return (await getAccess())?.merchant ?? null;
}

export async function requireMerchant(): Promise<MerchantRow> {
  return (await requireAccess()).merchant;
}
