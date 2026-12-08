const R = 15.9155; // circumference of 100

/** Circular percentage that sweeps to its value when it appears. */
export function RingGauge({ percent, size = 56 }: { percent: number; size?: number }) {
  const value = Math.max(0, Math.min(100, percent));
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" className="-rotate-90" aria-hidden>
      <circle cx="18" cy="18" r={R} fill="none" strokeWidth="3.2" className="stroke-black/[0.08]" />
      <circle
        cx="18"
        cy="18"
        r={R}
        fill="none"
        strokeWidth="3.2"
        strokeLinecap="round"
        pathLength={100}
        strokeDasharray="100"
        className="ring-sweep stroke-ink"
        style={{ ["--ring-to" as string]: 100 - value }}
      />
    </svg>
  );
}
