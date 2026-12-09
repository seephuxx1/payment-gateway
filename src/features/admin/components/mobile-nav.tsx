"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { shopRoutes } from "@/config/constants";
import { merchantLogout } from "@/features/auth/actions/merchant-auth.actions";
import { ThemeToggle } from "@/shared/ui/theme-toggle";
import { Icon } from "@/shared/ui/icons";
import { isActive, visibleGroups, type NavItem, type NavProps } from "./sidebar-nav";

const TAB_COUNT = 4;

function Badge({ n }: { n: number }) {
  return (
    <span className="absolute -top-1 -right-2 min-w-4 rounded-full bg-amber-500 px-1 text-center text-[10px] leading-4 font-semibold text-[#1a1203]">
      {n}
    </span>
  );
}

export function MobileNav({ permissions, counts, shopSlug }: NavProps & { shopSlug: string }) {
  const pathname = usePathname();
  // The sheet closes by itself on navigation because it is bound to the path it was opened on.
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === pathname;

  const groups = visibleGroups(permissions);
  const all = groups.flatMap((group) => group.items);
  const tabs: NavItem[] = all.slice(0, TAB_COUNT);
  const badge = (item: NavItem) => (item.badge ? counts[item.badge] : 0);
  const menuHasBadge = all.slice(TAB_COUNT).some((item) => badge(item) > 0);

  return (
    <>
      <nav
        aria-label="เมนูหลัก"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-black/[0.08] bg-paper/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden"
      >
        <ul className="mx-auto flex max-w-xl items-stretch justify-around px-1">
          {tabs.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <li key={item.href} className="flex-1">
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex flex-col items-center gap-1 py-2.5 text-[11px] transition ${
                    active ? "font-medium text-ink" : "text-black/45"
                  }`}
                >
                  <span className="relative">
                    <Icon name={item.icon} className="h-[22px] w-[22px]" />
                    {badge(item) > 0 && <Badge n={badge(item)} />}
                  </span>
                  <span className="max-w-full truncate">{item.label}</span>
                </Link>
              </li>
            );
          })}
          <li className="flex-1">
            <button
              type="button"
              onClick={() => setOpenAt(pathname)}
              aria-haspopup="dialog"
              aria-expanded={open}
              className={`flex w-full flex-col items-center gap-1 py-2.5 text-[11px] transition ${
                open ? "font-medium text-ink" : "text-black/45"
              }`}
            >
              <span className="relative">
                <Icon name="menu" className="h-[22px] w-[22px]" />
                {menuHasBadge && <span className="absolute -top-0.5 -right-1 h-2 w-2 rounded-full bg-amber-500" />}
              </span>
              เมนู
            </button>
          </li>
        </ul>
      </nav>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="เมนูทั้งหมด">
          <button
            type="button"
            aria-label="ปิดเมนู"
            onClick={() => setOpenAt(null)}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
          />
          <div className="rise absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto rounded-t-3xl border-t border-black/[0.08] bg-white px-5 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-lift">
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-black/15" />
            <div className="space-y-5">
              {groups.map((group) => (
                <section key={group.title}>
                  <h2 className="mb-2 px-1 text-[11px] font-medium tracking-wide text-black/40">{group.title}</h2>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {group.items.map((item) => {
                      const active = isActive(pathname, item.href);
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          aria-current={active ? "page" : undefined}
                          className={`relative flex flex-col items-center gap-1.5 rounded-2xl px-1 py-3 text-center text-[11px] leading-tight transition ${
                            active
                              ? "bg-ink font-medium text-white"
                              : "bg-black/[0.045] text-black/70 active:bg-black/10"
                          }`}
                        >
                          <Icon name={item.icon} className="h-5 w-5" />
                          {item.label}
                          {badge(item) > 0 && (
                            <span className="absolute top-1.5 right-1.5 rounded-full bg-amber-500 px-1.5 text-[10px] font-semibold text-[#1a1203]">
                              {badge(item)}
                            </span>
                          )}
                        </Link>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
            <div className="mt-5 flex items-center justify-between gap-3 border-t border-black/[0.08] pt-4 text-sm">
              <ThemeToggle />
              <a
                href={shopRoutes(shopSlug).wallet}
                target="_blank"
                rel="noreferrer"
                className="text-black/55 hover:text-ink"
              >
                เปิดหน้าลูกค้า ↗
              </a>
              <form action={merchantLogout}>
                <button type="submit" className="text-black/55 hover:text-rose-400">
                  ออกจากระบบ
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
