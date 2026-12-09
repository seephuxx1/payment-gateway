/** Flat mark: a check inside a ring. Solid colours only, no gradient or glow; follows the theme. */
export function BrandMark({ size = 36 }: { size?: number }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 32 32" className="shrink-0">
      <rect width="32" height="32" rx="9" className="fill-ink" />
      <g fill="none" className="stroke-paper" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="16" cy="16" r="8.5" />
        <path d="M12.4 16.3l2.6 2.6 4.8-5.4" />
      </g>
    </svg>
  );
}

export function Wordmark() {
  return (
    <span className="text-[16px] font-semibold tracking-tight text-ink">
      Payment <span className="font-normal text-black/45">Gateway</span>
    </span>
  );
}
