import type { ReactNode } from "react";
import { shopRoutes } from "@/config/constants";
import { merchantLogout } from "@/features/auth/actions/merchant-auth.actions";
import { MoneyCheckPill } from "@/features/line/components/money-check-pill";
import type { MerchantMoneyCheck } from "@/features/line";
import { Icon } from "@/shared/ui/icons";
import { ThemeToggle } from "@/shared/ui/theme-toggle";
import type { NotificationItem } from "../services/shell.service";
import { CommandSearch } from "./command-search";
import { MobileNav } from "./mobile-nav";
import { NotificationBell } from "./notification-bell";
import { PageCrumb, SearchButton, SidebarToggle } from "./shell-controls";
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

function Avatar({ text, size = "h-9 w-9" }: { text: string; size?: string }) {
  return (
    <span
      className={`flex ${size} shrink-0 items-center justify-center rounded-xl bg-ink text-sm font-semibold text-white`}
      aria-hidden
    >
      {text.trim().charAt(0).toUpperCase() || "S"}
    </span>
  );
}

export function PanelShell({ shop, user, permissions, counts, notifications, moneyCheck, children }: PanelShellProps) {
  const customerPage = shopRoutes(shop.slug).wallet;

  return (
    <div className="flex min-h-screen flex-1">
      <aside className="app-sidebar sticky top-0 hidden h-screen shrink-0 flex-col border-r border-black/[0.07] bg-white px-3 pt-4 pb-3 lg:flex">
        <div className="flex items-center gap-3 px-1.5 collapsed:flex-col collapsed:px-0">
          <Avatar text={shop.name} />
          <div className="min-w-0 flex-1 collapsed:hidden">
            <div className="truncate text-sm font-semibold">{shop.name}</div>
            <div className="truncate text-[11px] text-black/40">Payment Gateway</div>
          </div>
          <SidebarToggle />
        </div>

        <div className="mt-4">
          <SearchButton />
        </div>

        <div className="mt-5 min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
          <SidebarNav permissions={permissions} counts={counts} />
        </div>

        <div className="mt-3 space-y-2 border-t border-black/[0.07] pt-3">
          <a
            href={customerPage}
            target="_blank"
            rel="noopener noreferrer"
            title="ทดลองหน้าลูกค้า"
            className="flex h-9 items-center gap-3 rounded-xl px-3 text-sm text-black/55 transition hover:bg-black/[0.04] hover:text-ink collapsed:justify-center collapsed:px-0"
          >
            <Icon name="external" className="h-[18px] w-[18px] shrink-0" />
            <span className="collapsed:hidden">ทดลองหน้าลูกค้า</span>
          </a>

          <div className="flex items-center gap-2 rounded-2xl bg-black/[0.035] p-2 ring-1 ring-black/[0.05] collapsed:flex-col collapsed:bg-transparent collapsed:p-0 collapsed:ring-0">
            <Avatar text={user.name} size="h-8 w-8" />
            <div className="min-w-0 flex-1 collapsed:hidden">
              <div className="truncate text-sm font-medium">{user.name}</div>
              <div className="truncate text-[11px] text-black/40">{user.role}</div>
            </div>
            <form action={merchantLogout}>
              <button
                type="submit"
                title="ออกจากระบบ"
                aria-label="ออกจากระบบ"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-black/45 transition hover:bg-black/[0.07] hover:text-rose-500"
              >
                <Icon name="logout" className="h-[18px] w-[18px]" />
              </button>
            </form>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-black/[0.06] bg-paper/80 px-4 backdrop-blur sm:px-7 lg:px-10">
          <div className="flex min-w-0 items-center gap-3">
            <span className="lg:hidden">
              <Avatar text={shop.name} size="h-8 w-8" />
            </span>
            <PageCrumb />
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <CommandSearch />
            <span className="hidden lg:block">
              <ThemeToggle />
            </span>
            <NotificationBell initial={notifications} />
            <span className="max-w-[8.5rem] sm:max-w-none">
              <MoneyCheckPill initial={moneyCheck} />
            </span>
          </div>
        </header>
        <main className="min-w-0 flex-1 px-4 pt-7 pb-32 sm:px-7 lg:px-10 lg:py-9">
          <div className="w-full">{children}</div>
        </main>
      </div>
      <MobileNav
        permissions={permissions}
        counts={counts}
        shopSlug={shop.slug}
        shopName={shop.name}
        userName={user.name}
        userRole={user.role}
      />
    </div>
  );
}
