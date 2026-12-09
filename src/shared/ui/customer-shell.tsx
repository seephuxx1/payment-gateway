import Link from "next/link";
import type { ReactNode } from "react";
import { shopRoutes } from "@/config/constants";
import { AdminBackLink } from "@/features/auth/components/admin-back-link";
import { BrandMark } from "./brand";
import { ThemeToggle } from "./theme-toggle";

interface CustomerShellProps {
  shop: { id: number; slug: string; name: string };
  children: ReactNode;
  headerRight?: ReactNode;
}

export function CustomerShell({ shop, children, headerRight }: CustomerShellProps) {
  return (
    <div className="relative flex min-h-screen flex-1 flex-col overflow-hidden">
      <div aria-hidden className="backdrop-grid pointer-events-none absolute inset-0" />
      <header className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-5">
        <Link
          href={shopRoutes(shop.slug).wallet}
          className="flex items-center gap-2.5 rounded-xl outline-none focus-visible:ring-4 focus-visible:ring-black/10"
        >
          <BrandMark size={32} />
          <span className="text-[15px] font-semibold tracking-tight text-ink">{shop.name}</span>
        </Link>
        <div className="flex items-center gap-3">
          <AdminBackLink merchantId={shop.id} />
          <ThemeToggle />
          {headerRight}
        </div>
      </header>
      <main className="relative z-10 flex flex-1 items-start justify-center px-4 pt-2 pb-10 sm:pt-4">{children}</main>
    </div>
  );
}
