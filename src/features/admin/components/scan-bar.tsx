/** A bar that refills every poll interval, showing the checker is actively looking for new money. */
export function ScanBar({ seconds }: { seconds: number }) {
  return (
    <div className="px-5 pt-3" aria-hidden>
      <div className="h-1 overflow-hidden rounded-full bg-black/[0.07]">
        <div
          className="scan-fill h-full w-full origin-left rounded-full bg-emerald-400/70"
          style={{ animationDuration: `${seconds}s` }}
        />
      </div>
    </div>
  );
}
