"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { shopRoutes } from "@/config/constants";
import { merchantLogout } from "@/features/auth/actions/merchant-auth.actions";
import { Icon } from "@/shared/ui/icons";
import { ThemeToggle } from "@/shared/ui/theme-toggle";
import { OPEN_SEARCH_EVENT } from "./command-search";
import { isActive, visibleGroups, type NavItem, type NavProps } from "./sidebar-nav";

const TAB_COUNT = 4;

export function MobileNav({
  permissions,
  counts,
  shopSlug,
  shopName,
  userName,
  userRole,
}: NavProps & { shopSlug: string; shopName: string; userName: string; userRole: string }) {
  const pathname = usePathname();
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === pathname;

  const groups = visibleGroups(permissions);
  const all = groups.flatMap((group) => group.items);
  const tabs: NavItem[] = all.slice(0, TAB_COUNT);
  const badge = (item: NavItem) => (item.badge ? counts[item.badge] : 0);
  const menuHasBadge = all.slice(TAB_COUNT).some((item) => badge(item) > 0);
  const inMenu = !tabs.some((item) => isActive(pathname, item.href));

  return (
    <>
      <nav
        aria-label="เมนูหลัก"
        className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 lg:hidden"
      >
        <ul className="mx-auto flex max-w-md items-stretch gap-1 rounded-2xl bg-white p-1.5 shadow-lift ring-1 ring-black/10">
          {tabs.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <li key={item.href} className="min-w-0 flex-1">
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex flex-col items-center gap-1 rounded-xl py-2 text-[10.5px] transition ${
                    active ? "bg-ink font-semibold text-white" : "text-black/50 active:bg-black/[0.06]"
                  }`}
                >
                  <span className="relative">
                    <Icon name={item.icon} className="h-[21px] w-[21px]" />
                    {badge(item) > 0 && (
                      <span className="num absolute -top-1.5 -right-2.5 min-w-4 rounded-full bg-amber-500 px-1 text-center text-[10px] leading-4 font-semibold text-[#1a1203]">
                        {badge(item)}
                      </span>
                    )}
                  </span>
                  <span className="max-w-full truncate px-0.5">{item.label}</span>
                </Link>
              </li>
            );
          })}
          <li className="min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setOpenAt(pathname)}
              aria-haspopup="dialog"
              aria-expanded={open}
              className={`flex w-full flex-col items-center gap-1 rounded-xl py-2 text-[10.5px] transition ${
                open || inMenu ? "bg-ink font-semibold text-white" : "text-black/50 active:bg-black/[0.06]"
              }`}
            >
              <span className="relative">
                <Icon name="menu" className="h-[21px] w-[21px]" />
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
            className="absolute inset-0 backdrop-blur-md"
          />
          <div className="rise absolute inset-x-0 bottom-0 max-h-[88vh] overflow-y-auto rounded-t-3xl border-t border-black/[0.08] bg-white px-4 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-lift">
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-black/15" />

            <div className="mb-4 flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ink text-sm font-semibold text-white">
                {shopName.trim().charAt(0).toUpperCase() || "S"}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">{shopName}</div>
                <div className="truncate text-xs text-black/45">
                  {userName} · {userRole}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpenAt(null)}
                aria-label="ปิด"
                className="flex h-9 w-9 items-center justify-center rounded-full text-black/50 ring-1 ring-black/10"
              >
                ✕
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setOpenAt(null);
                window.dispatchEvent(new Event(OPEN_SEARCH_EVENT));
              }}
              className="mb-5 flex h-11 w-full items-center gap-2.5 rounded-xl bg-black/[0.045] px-3.5 text-sm text-black/45 ring-1 ring-black/[0.06]"
            >
              <Icon name="search" className="h-4 w-4" />
              ค้นหาธุรกรรม ลูกค้า คำขอถอน
            </button>

            <div className="space-y-5">
              {groups.map((group) => (
                <section key={group.title}>
                  <h2 className="mb-2 px-1 text-[11px] font-semibold tracking-wide text-black/40">{group.title}</h2>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {group.items.map((item) => {
                      const active = isActive(pathname, item.href);
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          aria-current={active ? "page" : undefined}
                          className={`relative flex flex-col items-center gap-2 rounded-2xl px-1 py-3.5 text-center text-[11px] leading-tight transition ${
                            active
                              ? "bg-ink font-semibold text-white"
                              : "bg-black/[0.04] text-black/70 ring-1 ring-black/[0.05] active:bg-black/10"
                          }`}
                        >
                          <Icon name={item.icon} className="h-5 w-5" />
                          {item.label}
                          {badge(item) > 0 && (
                            <span className="num absolute top-1.5 right-1.5 rounded-full bg-amber-500 px-1.5 text-[10px] font-semibold text-[#1a1203]">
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

            <div className="mt-6 grid grid-cols-[auto_1fr_1fr] items-center gap-2 border-t border-black/[0.08] pt-4 text-sm">
              <ThemeToggle />
              <a
                href={shopRoutes(shopSlug).wallet}
                target="_blank"
                rel="noreferrer"
                className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-black/[0.04] text-black/65 ring-1 ring-black/[0.06]"
              >
                <Icon name="external" className="h-4 w-4" />
                หน้าลูกค้า
              </a>
              <form action={merchantLogout}>
                <button
                  type="submit"
                  className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-rose-50 font-medium text-rose-700 ring-1 ring-rose-600/15"
                >
                  <Icon name="logout" className="h-4 w-4" />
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
