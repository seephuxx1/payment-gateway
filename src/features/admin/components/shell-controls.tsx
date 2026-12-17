"use client";

import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { Icon } from "@/shared/ui/icons";
import { OPEN_SEARCH_EVENT } from "./command-search";
import { findNav } from "./sidebar-nav";

function subscribe(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-sidebar"] });
  return () => observer.disconnect();
}

const collapsedNow = () => document.documentElement.dataset.sidebar === "collapsed";

/** Shrinks the desktop sidebar to icons and back; remembered on this device. */
export function SidebarToggle() {
  const collapsed = useSyncExternalStore(subscribe, collapsedNow, () => false);

  function flip() {
    const next = collapsed ? "expanded" : "collapsed";
    document.documentElement.dataset.sidebar = next;
    try {
      localStorage.setItem("sidebar", next);
    } catch {
      /* private mode: the choice just will not persist */
    }
  }

  return (
    <button
      type="button"
      onClick={flip}
      aria-label={collapsed ? "ขยายเมนู" : "ย่อเมนู"}
      title={collapsed ? "ขยายเมนู" : "ย่อเมนู"}
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-black/55 ring-1 ring-black/10 transition hover:text-ink"
    >
      <Icon name={collapsed ? "chevronRight" : "chevronLeft"} className="h-4 w-4" />
    </button>
  );
}

export function SearchButton() {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(OPEN_SEARCH_EVENT))}
      title="ค้นหา (⌘K)"
      className="flex h-10 w-full items-center gap-2.5 rounded-xl bg-black/[0.04] px-3 text-sm text-black/45 ring-1 ring-black/[0.06] transition hover:text-ink collapsed:justify-center collapsed:px-0"
    >
      <Icon name="search" className="h-4 w-4 shrink-0" />
      <span className="flex-1 text-left collapsed:hidden">ค้นหา…</span>
      <kbd className="rounded-md bg-black/[0.07] px-1.5 py-0.5 font-sans text-[10px] collapsed:hidden">⌘K</kbd>
    </button>
  );
}

/** Where you are: the page's section and name, read from the menu. */
export function PageCrumb() {
  const pathname = usePathname();
  const found = findNav(pathname);
  if (!found) return null;
  return (
    <div className="flex min-w-0 items-center gap-2 text-sm">
      <span className="hidden shrink-0 text-black/40 sm:inline">{found.group}</span>
      <span aria-hidden className="hidden text-black/20 sm:inline">
        /
      </span>
      <span className="truncate font-semibold text-ink">{found.item.label}</span>
    </div>
  );
}
