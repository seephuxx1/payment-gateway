"use client";

import { useLayoutEffect, useRef } from "react";

type Format = "baht" | "int" | "percent";

const DURATION_MS = 900;

function render(kind: Format, value: number): string {
  if (kind === "baht") {
    return (value / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  return Math.round(value).toLocaleString("en-US");
}

/** Number that eases up to its value when it appears or changes. Server markup already holds the final value. */
export function CountUp({
  value,
  kind = "int",
  prefix = "",
  suffix = "",
}: {
  value: number;
  kind?: Format;
  prefix?: string;
  suffix?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(0);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      shown.current = value;
      return;
    }
    const from = shown.current;
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / DURATION_MS);
      const eased = 1 - Math.pow(1 - t, 3);
      shown.current = from + (value - from) * eased;
      el.textContent = `${prefix}${render(kind, shown.current)}${suffix}`;
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, kind, prefix, suffix]);

  return (
    <span ref={ref} className="num">
      {prefix}
      {render(kind, value)}
      {suffix}
    </span>
  );
}
