"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { formatBaht } from "@/shared/utils/money";
import { fetchLiveFeed } from "../actions/shell.actions";
import type { FeedItem, FeedKind } from "../services/live-feed.service";

const POLL_MS = 8_000;
const TICK_MS = 20_000;

const KIND: Record<FeedKind, { sign: string; amount: string; dot: string }> = {
  deposit: { sign: "+", amount: "text-emerald-300", dot: "bg-emerald-400" },
  withdrawal: { sign: "−", amount: "text-black/70", dot: "bg-sky-400" },
  unmatched: { sign: "", amount: "text-amber-300", dot: "bg-amber-400" },
};

function ago(at: number, now: number): string {
  const seconds = Math.max(0, Math.round((now - at) / 1000));
  if (seconds < 45) return "เมื่อสักครู่";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} นาทีที่แล้ว`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} ชม.ที่แล้ว`;
  return `${Math.round(hours / 24)} วันที่แล้ว`;
}

export function LiveFeed({ initial, serverNow }: { initial: FeedItem[]; serverNow: number }) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [now, setNow] = useState(serverNow);
  const known = useRef(new Set(initial.map((item) => item.id)));
  const [fresh, setFresh] = useState<Set<string>>(new Set());

  useEffect(() => {
    let stopped = false;
    const poll = async () => {
      if (document.hidden) return;
      try {
        const next = await fetchLiveFeed();
        if (stopped) return;
        const added = next.filter((item) => !known.current.has(item.id)).map((item) => item.id);
        next.forEach((item) => known.current.add(item.id));
        setItems(next);
        setNow(Date.now());
        if (added.length > 0) {
          setFresh(new Set(added));
          router.refresh(); // totals, chart and badges catch up with the new money
          setTimeout(() => !stopped && setFresh(new Set()), 4_000);
        }
      } catch {
        /* keep the last good list; the next poll retries */
      }
    };
    const pollTimer = setInterval(poll, POLL_MS);
    const tickTimer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => {
      stopped = true;
      clearInterval(pollTimer);
      clearInterval(tickTimer);
    };
  }, [router]);

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center px-5 py-14 text-center">
        <span className="radar radar-ok mb-4" aria-hidden>
          <i />
          <i />
          <b />
        </span>
        <div className="text-sm font-medium">กำลังรอเงินเข้า</div>
        <p className="mt-1 text-xs text-black/40">รายการใหม่จะปรากฏที่นี่ทันทีที่ระบบตรวจพบ</p>
      </div>
    );
  }

  return (
    <ul className="divide-y divide-black/[0.05]" aria-live="polite">
      {items.map((item) => {
        const style = KIND[item.kind];
        return (
          <li key={item.id} className={fresh.has(item.id) ? "feed-in" : undefined}>
            <Link
              href={item.href}
              className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-black/[0.03]"
            >
              <span className={`h-2 w-2 shrink-0 rounded-full ${style.dot}`} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm">{item.title}</span>
                <span className="block text-xs text-black/40">
                  {item.detail} · {ago(item.at, now)}
                </span>
              </span>
              <span className={`num shrink-0 text-sm font-semibold ${style.amount}`}>
                {style.sign}฿{formatBaht(item.amountSatang)}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
