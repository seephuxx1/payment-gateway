import type { ReactNode } from "react";
import { shopRoutes } from "@/config/constants";
import { merchantLogout } from "@/features/auth/actions/merchant-auth.actions";
import { BrandMark, Wordmark } from "@/shared/ui/brand";
import { SidebarNav } from "./sidebar-nav";

interface PanelShellProps {
  shop: { name: string; slug: string };
  children: ReactNode;
}

export function PanelShell({ shop, children }: PanelShellProps) {
  const customerPage = shopRoutes(shop.slug).wallet;
  return (
    <div className="flex min-h-screen flex-1">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-[#0b0b0f] p-4 md:flex">
        <div className="flex items-center gap-3 px-2 pt-2 pb-8">
          <BrandMark size={34} />
          <div className="leading-tight">
            <Wordmark light />
            <div className="max-w-[150px] truncate text-[11px] text-white/40">{shop.name}</div>
          </div>
        </div>

        <SidebarNav />

        <div className="mt-auto space-y-1 border-t border-white/[0.07] pt-4">
          <a
            href={customerPage}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between rounded-xl px-3 py-2.5 text-sm text-white/55 transition hover:bg-white/[0.06] hover:text-white"
          >
            หน้าลูกค้า
            <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current stroke-[1.6]" aria-hidden>
              <path d="M7 17 17 7M8 7h9v9" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </a>
          <form action={merchantLogout}>
            <button
              type="submit"
              className="w-full rounded-xl px-3 py-2.5 text-left text-sm text-white/55 transition hover:bg-white/[0.06] hover:text-white"
            >
              ออกจากระบบ
            </button>
          </form>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-3 bg-[#0b0b0f] px-4 py-3 md:hidden">
          <BrandMark size={30} />
          <SidebarNav horizontal />
          <a href={customerPage} target="_blank" rel="noopener noreferrer" className="text-xs text-white/60">
            หน้าลูกค้า ↗
          </a>
        </header>
        <main className="min-w-0 flex-1 px-5 py-8 md:px-10 md:py-10">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
