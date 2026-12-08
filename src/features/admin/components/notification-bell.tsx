"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { fetchNotifications } from "../actions/shell.actions";
import type { NotificationItem } from "../services/shell.service";

const REFRESH_MS = 30_000;
const TONE = { amber: "bg-amber-500", rose: "bg-rose-500", slate: "bg-black/30" } as const;

export function NotificationBell({ initial }: { initial: NotificationItem[] }) {
  const [items, setItems] = useState(initial);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let stopped = false;
    const timer = setInterval(async () => {
      const next = await fetchNotifications().catch(() => null);
      if (!stopped && next) setItems(next);
    }, REFRESH_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onClick = (event: MouseEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="การแจ้งเตือน"
        className="relative flex h-9 w-9 items-center justify-center rounded-full text-black/55 ring-1 ring-black/10 transition hover:text-ink"
      >
        <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] fill-none stroke-current stroke-[1.7]" aria-hidden>
          <path
            d="M6 9a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6Zm4 9a2 2 0 0 0 4 0"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        {items.length > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold text-[#fff]">
            {items.length}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-2 w-80 overflow-hidden rounded-2xl bg-white shadow-lift ring-1 ring-black/10">
          <div className="border-b border-black/[0.06] px-4 py-3 text-sm font-semibold">การแจ้งเตือน</div>
          {items.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-black/40">ไม่มีเรื่องที่ต้องดู</p>
          ) : (
            <ul className="max-h-96 divide-y divide-black/[0.05] overflow-y-auto">
              {items.map((item) => (
                <li key={item.id}>
                  <Link
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className="flex gap-3 px-4 py-3 transition hover:bg-black/[0.03]"
                  >
                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${TONE[item.tone]}`} />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium">{item.title}</span>
                      <span className="block text-xs leading-relaxed text-black/45">{item.detail}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
