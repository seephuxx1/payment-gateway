import type { Permission } from "@/config/permissions";

export interface RoleRow {
  id: number;
  merchant_id: number;
  name: string;
  permissions: string[];
  is_system: boolean;
  created_at: number;
}

export interface MemberRow {
  id: number;
  merchant_id: number;
  role_id: number;
  email: string;
  name: string;
  password_hash: string;
  is_owner: boolean;
  status: "active" | "disabled";
  created_at: number;
  last_login_at: number | null;
  totp_secret: string | null;
  totp_enabled_at: number | null;
  totp_last_step: number;
  recovery_hashes: string[];
}

export interface MemberWithRole extends MemberRow {
  role_name: string;
  role_permissions: string[];
}

export interface AccessContext {
  member: MemberRow;
  roleName: string;
  permissions: ReadonlySet<Permission>;
}
