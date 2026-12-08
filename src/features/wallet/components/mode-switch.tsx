import Link from "next/link";

export function ModeSwitch({ slug, mode }: { slug: string; mode: "direct" | "amount" }) {
  const item = (value: "direct" | "amount", label: string, hint: string) => (
    <Link
      href={`/s/${slug}/wallet?mode=${value}`}
      aria-current={mode === value ? "true" : undefined}
      className={`flex-1 rounded-xl px-3 py-2 text-center text-xs transition ${
        mode === value ? "bg-ink font-medium text-white" : "text-black/55 hover:text-ink"
      }`}
    >
      <span className="block text-[13px]">{label}</span>
      <span className={`block text-[11px] ${mode === value ? "opacity-70" : "opacity-60"}`}>{hint}</span>
    </Link>
  );
  return (
    <div className="flex gap-1 rounded-2xl bg-black/[0.05] p-1">
      {item("direct", "โอนตรง", "ไม่ต้องกรอกยอด")}
      {item("amount", "ระบุยอดฝาก", "โอนตรงตามยอด")}
    </div>
  );
}
