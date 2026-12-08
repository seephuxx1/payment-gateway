"use client";

import { useEffect, useRef, useState } from "react";
import { formatBaht } from "@/shared/utils/money";

/** Floats a "+฿x" chip up and away whenever the watched total increases after the first render. */
export function MoneyChip({ total }: { total: number }) {
  const previous = useRef(total);
  const [chip, setChip] = useState<{ key: number; amount: number } | null>(null);

  useEffect(() => {
    const gained = total - previous.current;
    previous.current = total;
    if (gained <= 0) return;
    setChip({ key: Date.now(), amount: gained });
    const timer = setTimeout(() => setChip(null), 2600);
    return () => clearTimeout(timer);
  }, [total]);

  if (!chip) return null;
  return (
    <span
      key={chip.key}
      aria-hidden
      className="chip-float num pointer-events-none absolute top-4 right-5 rounded-full bg-emerald-400/15 px-2.5 py-1 text-xs font-semibold text-emerald-300"
    >
      +฿{formatBaht(chip.amount)}
    </span>
  );
}
