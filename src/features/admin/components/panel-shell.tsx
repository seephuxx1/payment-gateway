import type { ReactNode } from "react";
import { shopRoutes } from "@/config/constants";
import { merchantLogout } from "@/features/auth/actions/merchant-auth.actions";
import { MoneyCheckPill } from "@/features/line/components/money-check-pill";
import type { MerchantMoneyCheck } from "@/features/line";
import { BrandMark, Wordmark } from "@/shared/ui/brand";
import { Icon } from "@/shared/ui/icons";
import type { NotificationItem } from "../services/shell.service";
import { ThemeToggle } from "@/shared/ui/theme-toggle";
import { CommandSearch } from "./command-search";
import { NotificationBell } from "./notification-bell";
import { MobileNav } from "./mobile-nav";
import { SidebarNav } from "./sidebar-nav";

interface PanelShellProps {
  shop: { name: string; slug: string };
  user: { name: string; role: string };
  permissions: string[];
  counts: { review: number; withdrawals: number };
  notifications: NotificationItem[];
  moneyCheck: MerchantMoneyCheck;
  children: ReactNode;
}

export function PanelShell({ shop, user, permissions, counts, notifications, moneyCheck, children }: PanelShellProps) {
  const customerPage = shopRoutes(shop.slug).wallet;
  const initial = shop.name.trim().charAt(0).toUpperCase() || "S";

  return (
    <div className="flex min-h-screen flex-1">
      <aside className="sticky top-0 hidden h-screen w-[248px] shrink-0 flex-col border-r border-black/[0.07] bg-white/70 p-4 backdrop-blur lg:flex">
        <div className="flex items-center gap-2.5 px-2 pt-1 pb-5">
          <BrandMark size={32} />
          <Wordmark />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto pr-1">
          <SidebarNav permissions={permissions} counts={counts} />
        </div>

        <div className="space-y-2 pt-3">
          <a
            href={customerPage}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between rounded-xl px-3 py-2 text-sm text-black/55 transition hover:bg-black/[0.045] hover:text-ink"
          >
            เปิดหน้าลูกค้า
            <Icon name="external" className="h-4 w-4" />
          </a>
          <div className="flex items-center gap-3 rounded-2xl bg-black/[0.035] p-2.5 ring-1 ring-black/[0.05]">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-ink text-sm font-semibold text-white">
              {initial}
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium">{user.name}</div>
              <div className="truncate text-[11px] text-black/40">
                {user.role} · {shop.name}
              </div>
            </div>
            <form action={merchantLogout}>
              <button
                type="submit"
                title="ออกจากระบบ"
                aria-label="ออกจากระบบ"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-black/45 transition hover:bg-black/[0.07] hover:text-ink"
              >
                <Icon name="logout" className="h-[18px] w-[18px]" />
              </button>
            </form>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-black/[0.06] bg-paper/80 px-5 py-3 backdrop-blur sm:px-7 lg:px-10">
          <div className="flex min-w-0 items-center gap-3 lg:hidden">
            <BrandMark size={28} />
            <span className="truncate text-sm font-semibold">{shop.name}</span>
          </div>
          <div className="hidden text-sm text-black/40 lg:block">{shop.name}</div>
          <div className="flex items-center gap-2.5">
            <CommandSearch />
            <ThemeToggle />
            <NotificationBell initial={notifications} />
            <MoneyCheckPill initial={moneyCheck} />
          </div>
        </header>
        <main className="min-w-0 flex-1 px-5 pt-8 pb-28 sm:px-7 lg:px-10 lg:py-9">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>
      <MobileNav permissions={permissions} counts={counts} shopSlug={shop.slug} />
    </div>
  );
}
