export const PERMISSION_GROUPS = [
  {
    title: "ธุรกรรมและเงิน",
    items: [
      { key: "payments.read", label: "ดูธุรกรรม" },
      { key: "payments.manage", label: "ยืนยัน/ยกเลิกรายการฝากเอง" },
      { key: "review.manage", label: "จัดการคิวตรวจสอบเงินเข้า" },
      { key: "wallet.read", label: "ดูกระเป๋าและสมุดบัญชี" },
    ],
  },
  {
    title: "ลูกค้าและการถอน",
    items: [
      { key: "customers.read", label: "ดูข้อมูลลูกค้า" },
      { key: "customers.manage", label: "แก้ไข/ปรับยอด/ระงับลูกค้า" },
      { key: "withdrawals.read", label: "ดูคำขอถอน" },
      { key: "withdrawals.manage", label: "อนุมัติ/ปฏิเสธ/ยืนยันการโอนถอน" },
    ],
  },
  {
    title: "เชื่อมต่อและตั้งค่า",
    items: [
      { key: "developers.manage", label: "จัดการ API key" },
      { key: "webhooks.manage", label: "จัดการ Webhook" },
      { key: "settings.manage", label: "ตั้งค่าบัญชีรับเงินและการเชื่อมต่อ" },
      { key: "team.manage", label: "จัดการทีมและบทบาท" },
      { key: "audit.read", label: "ดูบันทึกกิจกรรม" },
    ],
  },
] as const;

export type Permission = (typeof PERMISSION_GROUPS)[number]["items"][number]["key"];

export const PERMISSION_ITEMS: { key: Permission; label: string }[] = PERMISSION_GROUPS.flatMap((group) =>
  group.items.map((item) => ({ key: item.key as Permission, label: item.label as string })),
);

export const ALL_PERMISSIONS: Permission[] = PERMISSION_ITEMS.map((item) => item.key);

export interface SystemRole {
  name: string;
  description: string;
  permissions: Permission[];
}

export const OWNER_ROLE_NAME = "เจ้าของ";

export const SYSTEM_ROLES: SystemRole[] = [
  { name: OWNER_ROLE_NAME, description: "ทำได้ทุกอย่าง", permissions: ALL_PERMISSIONS },
  {
    name: "ผู้ดูแล",
    description: "จัดการทุกอย่างยกเว้นทีมและบทบาท",
    permissions: ALL_PERMISSIONS.filter((key) => key !== "team.manage"),
  },
  {
    name: "การเงิน",
    description: "ดูแลธุรกรรม คิวตรวจสอบ ลูกค้า และการถอน",
    permissions: [
      "payments.read",
      "payments.manage",
      "review.manage",
      "wallet.read",
      "customers.read",
      "customers.manage",
      "withdrawals.read",
      "withdrawals.manage",
      "audit.read",
    ],
  },
  {
    name: "ซัพพอร์ต",
    description: "ดูข้อมูลและช่วยลูกค้า",
    permissions: ["payments.read", "customers.read", "review.manage", "withdrawals.read"],
  },
  {
    name: "ผู้ชม",
    description: "ดูอย่างเดียว",
    permissions: ["payments.read", "customers.read", "wallet.read", "withdrawals.read"],
  },
];

export function isPermission(value: string): value is Permission {
  return (ALL_PERMISSIONS as string[]).includes(value);
}
