"use client";

import { useState, type ReactNode } from "react";

export interface ChartTip {
  /** Position inside the plot, 0–100. */
  x: number;
  y: number;
  label: string;
  amount: string;
  count: number;
}

/** Adds a guide line, a highlighted point and a tooltip that follow the pointer over a server-rendered chart. */
export function ChartHover({ tips, children }: { tips: ChartTip[]; children: ReactNode }) {
  const [active, setActive] = useState<number | null>(null);
  const tip = active === null ? null : tips[active];

  const move = (event: React.PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - box.left) / box.width;
    let best = 0;
    let bestDistance = Infinity;
    tips.forEach((item, index) => {
      const distance = Math.abs(item.x / 100 - ratio);
      if (distance < bestDistance) {
        best = index;
        bestDistance = distance;
      }
    });
    setActive(best);
  };

  return (
    <div className="relative touch-pan-y" onPointerMove={move} onPointerLeave={() => setActive(null)}>
      {children}
      {tip && (
        <>
          <span
            aria-hidden
            className="pointer-events-none absolute top-2 bottom-7 w-px bg-black/25"
            style={{ left: `${tip.x}%` }}
          />
          <span
            aria-hidden
            className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ink bg-paper"
            style={{ left: `${tip.x}%`, top: `${tip.y}%` }}
          />
          <div
            role="status"
            className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-xl border border-black/10 bg-white px-3 py-2 text-xs whitespace-nowrap shadow-soft"
            style={{ left: `clamp(15%, ${tip.x}%, 85%)`, top: `max(0%, calc(${tip.y}% - 88px))` }}
          >
            <div className="text-black/45">{tip.label}</div>
            <div className="num text-sm font-semibold">{tip.amount}</div>
            <div className="text-black/40">{tip.count} รายการ</div>
          </div>
        </>
      )}
    </div>
  );
}
