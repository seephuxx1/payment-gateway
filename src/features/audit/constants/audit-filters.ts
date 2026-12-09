import type { AuditFilters } from "../models/audit.model";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
type Raw = Record<string, string | string[] | undefined>;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

export function parseAuditFilters(raw: Raw): AuditFilters {
  const from = first(raw.from);
  const to = first(raw.to);
  const page = Number(first(raw.page));
  return {
    q: first(raw.q).trim().slice(0, 80),
    action: first(raw.action).slice(0, 60),
    actor: first(raw.actor).slice(0, 60),
    from: DATE_PATTERN.test(from) ? from : "",
    to: DATE_PATTERN.test(to) ? to : "",
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

export function auditFiltersToQuery(filters: AuditFilters, overrides: Partial<AuditFilters> = {}): string {
  const merged = { ...filters, ...overrides };
  const params = new URLSearchParams();
  if (merged.q) params.set("q", merged.q);
  if (merged.action) params.set("action", merged.action);
  if (merged.actor) params.set("actor", merged.actor);
  if (merged.from) params.set("from", merged.from);
  if (merged.to) params.set("to", merged.to);
  if (merged.page > 1) params.set("page", String(merged.page));
  const text = params.toString();
  return text ? `?${text}` : "";
}

export const ACTION_LABEL: Record<string, string> = {
  "auth.login": "เข้าสู่ระบบ",
  "auth.logout": "ออกจากระบบ",
  "auth.password_changed": "เปลี่ยนรหัสผ่าน",
  "merchant.created": "สร้างร้าน",
  "deposit.paid": "ได้รับเงินฝาก",
  "deposit.cancelled": "ยกเลิกรายการฝาก",
  "deposit.confirmed_manually": "ยืนยันรับเงินเอง",
  "review.credited": "เติมเงินจากคิวตรวจสอบ",
  "review.dismissed": "ปัดรายการจากคิวตรวจสอบ",
  "withdrawal.requested": "คำขอถอนใหม่",
  "withdrawal.approved": "อนุมัติคำขอถอน",
  "withdrawal.rejected": "ปฏิเสธคำขอถอน",
  "withdrawal.cancelled": "ยกเลิกคำขอถอน",
  "withdrawal.paid": "โอนถอนสำเร็จ",
  "customer.balance_adjusted": "ปรับเครดิตลูกค้า",
  "customer.blocked": "ระงับลูกค้า",
  "customer.unblocked": "ปลดระงับลูกค้า",
  "receiver.created": "เพิ่มบัญชีรับเงิน",
  "receiver.updated": "แก้ไขบัญชีรับเงิน",
  "receiver.primary": "ตั้งบัญชีหลัก",
  "receiver.enabled": "เปิดใช้งานบัญชี",
  "receiver.disabled": "ปิดใช้งานบัญชี",
  "receiver.deleted": "ลบบัญชีรับเงิน",
  "line.connected": "เชื่อมต่อ Payment",
  "line.disconnected": "ยกเลิกการเชื่อมต่อ",
  "line.rescan": "ตรวจเงินเข้าย้อนหลัง",
  "api_key.created": "สร้าง API key",
  "api_key.revoked": "ยกเลิก API key",
  "webhook.secret_rotated": "สร้าง secret ใหม่",
  "webhook.endpoint_created": "เพิ่ม webhook endpoint",
  "webhook.endpoint_updated": "แก้ webhook endpoint",
  "webhook.endpoint_deleted": "ลบ webhook endpoint",
  "webhook.test": "ทดสอบ webhook",
  "team.member_added": "เพิ่มสมาชิกทีม",
  "team.member_updated": "แก้ไขสมาชิกทีม",
  "team.member_removed": "ลบสมาชิกทีม",
  "team.password_reset": "รีเซ็ตรหัสผ่านสมาชิก",
  "team.role_created": "สร้างบทบาท",
  "team.role_updated": "แก้สิทธิ์บทบาท",
  "team.role_deleted": "ลบบทบาท",
  "settings.shop_name": "เปลี่ยนชื่อร้าน",
  "settings.withdraw": "ตั้งค่าการถอน",
  "settings.slip": "ตั้งค่าสลิป",
  "slip.issued": "ออกสลิป",
  "slip.revoked": "ถอนสลิป",
};
