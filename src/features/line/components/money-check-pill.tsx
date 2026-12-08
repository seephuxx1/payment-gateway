"use client";

import { useEffect, useState } from "react";
import { refreshMoneyCheck } from "../actions/money-check.actions";
import type { MoneyCheck, MoneyCheckTone } from "../services/money-check.service";

const REFRESH_MS = 15_000;

const TONE: Record<MoneyCheckTone, { wrap: string; dot: string }> = {
  green: { wrap: "bg-emerald-50 text-emerald-800 ring-emerald-600/15", dot: "bg-emerald-500" },
  amber: { wrap: "bg-amber-50 text-amber-800 ring-amber-600/20", dot: "bg-amber-500" },
  rose: { wrap: "bg-rose-50 text-rose-700 ring-rose-600/15", dot: "bg-rose-500" },
  slate: { wrap: "bg-black/[0.04] text-black/60 ring-black/10", dot: "bg-black/30" },
};

function ago(ms: number | null, now: number): string | null {
  if (!ms || !now) return null;
  const seconds = Math.max(0, Math.round((now - ms) / 1000));
  if (seconds < 60) return `${seconds} วินาทีที่แล้ว`;
  const minutes = Math.round(seconds / 60);
  return minutes < 60 ? `${minutes} นาทีที่แล้ว` : `${Math.round(minutes / 60)} ชั่วโมงที่แล้ว`;
}

export function MoneyCheckPill({ initial }: { initial: MoneyCheck }) {
  const [check, setCheck] = useState(initial);
  const [now, setNow] = useState(0);

  useEffect(() => {
    let stopped = false;
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const clock = setInterval(tick, 5_000);
    const refresh = setInterval(async () => {
      const next = await refreshMoneyCheck().catch(() => null);
      if (!stopped && next) setCheck(next);
    }, REFRESH_MS);
    return () => {
      stopped = true;
      clearTimeout(first);
      clearInterval(clock);
      clearInterval(refresh);
    };
  }, []);

  const tone = TONE[check.tone];
  const last = ago(check.lastPollAt, now);

  return (
    <div
      className={`inline-flex max-w-full items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium ring-1 ring-inset ${tone.wrap}`}
      title={check.detail}
    >
      <span className="relative flex h-2 w-2 shrink-0">
        {check.tone === "green" && (
          <span className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-60 ${tone.dot}`} />
        )}
        <span className={`relative inline-flex h-2 w-2 rounded-full ${tone.dot}`} />
      </span>
      <span className="truncate">{check.label}</span>
      {last && <span className="hidden font-normal opacity-60 sm:inline">· {last}</span>}
    </div>
  );
}
