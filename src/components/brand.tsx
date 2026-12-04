/** เครื่องหมายแบรนด์: สี่เหลี่ยมมนสีดำไล่เฉด มีขอบแสงบางๆ และสัญลักษณ์ ฿ */
export function BrandMark({ size = 36 }: { size?: number }) {
  return (
    <span
      aria-hidden
      style={{ width: size, height: size, fontSize: size * 0.5 }}
      className="relative flex shrink-0 items-center justify-center rounded-[28%] bg-gradient-to-b from-zinc-700 to-black font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_6px_16px_-6px_rgba(0,0,0,0.6)]"
    >
      ฿
    </span>
  );
}

export function Wordmark({ light = false }: { light?: boolean }) {
  return (
    <span className={`text-[15px] font-semibold tracking-tight ${light ? "text-white" : "text-ink"}`}>
      Payment<span className={light ? "text-white/50" : "text-black/40"}>Gateway</span>
    </span>
  );
}
