"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ROUTES } from "@/config/constants";
import type { Permission } from "@/config/permissions";
import { Icon, type IconName } from "@/shared/ui/icons";

export interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  permission?: Permission;
  badge?: "review" | "withdrawals";
}

const GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: "ธุรกิจ",
    items: [
      { href: ROUTES.admin, label: "ภาพรวม", icon: "overview" },
      { href: ROUTES.adminPayments, label: "ธุรกรรม", icon: "payments", permission: "payments.read" },
      { href: ROUTES.adminReview, label: "คิวตรวจสอบ", icon: "review", permission: "review.manage", badge: "review" },
      { href: ROUTES.adminCustomers, label: "ลูกค้า", icon: "customers", permission: "customers.read" },
      {
        href: ROUTES.adminWithdrawals,
        label: "คำขอถอน",
        icon: "send",
        permission: "withdrawals.read",
        badge: "withdrawals",
      },
      { href: ROUTES.adminReports, label: "รายงาน", icon: "chart", permission: "wallet.read" },
      { href: ROUTES.adminWallet, label: "สมุดบัญชี", icon: "wallet", permission: "wallet.read" },
    ],
  },
  {
    title: "การเงินของร้าน",
    items: [
      { href: ROUTES.adminAccounts, label: "บัญชีรับเงิน", icon: "bank", permission: "settings.manage" },
      { href: ROUTES.adminBilling, label: "ค่าบริการ", icon: "receipt", permission: "wallet.read" },
    ],
  },
  {
    title: "เชื่อมต่อ",
    items: [
      { href: ROUTES.adminApiKeys, label: "API Key", icon: "key", permission: "developers.manage" },
      { href: ROUTES.adminWebhooks, label: "Webhook", icon: "webhook", permission: "webhooks.manage" },
      { href: ROUTES.adminSandbox, label: "Sandbox", icon: "flask", permission: "developers.manage" },
      { href: ROUTES.docs, label: "API Docs", icon: "docs" },
    ],
  },
  {
    title: "ระบบ",
    items: [
      { href: ROUTES.adminTeam, label: "ทีมและบทบาท", icon: "team" },
      { href: ROUTES.adminAudit, label: "บันทึกกิจกรรม", icon: "clock", permission: "audit.read" },
      { href: ROUTES.adminSettings, label: "ตั้งค่า", icon: "settings" },
    ],
  },
];

export function isActive(pathname: string, href: string): boolean {
  return href === ROUTES.admin ? pathname === ROUTES.admin : pathname.startsWith(href);
}

export function visibleGroups(permissions: string[]) {
  return GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.permission || permissions.includes(item.permission)),
  })).filter((group) => group.items.length > 0);
}

export interface NavProps {
  permissions: string[];
  counts: { review: number; withdrawals: number };
}

export function SidebarNav({ permissions, counts }: NavProps) {
  const pathname = usePathname();

  return (
    <nav className="space-y-5">
      {visibleGroups(permissions).map((group) => (
        <div key={group.title}>
          <div className="mb-1.5 px-3 text-[11px] font-medium tracking-wide text-black/35">{group.title}</div>
          <div className="space-y-0.5">
            {group.items.map((item) => {
              const active = isActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center gap-3 rounded-xl px-3 py-1.5 text-sm transition ${
                    active ? "bg-ink font-medium text-white" : "text-black/60 hover:bg-black/[0.045] hover:text-ink"
                  }`}
                >
                  <Icon name={item.icon} className="h-[18px] w-[18px]" />
                  <span className="flex-1">{item.label}</span>
                  {item.badge && counts[item.badge] > 0 && (
                    <span className="rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-semibold text-[#1a1203]">
                      {counts[item.badge]}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}
