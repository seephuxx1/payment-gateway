import Link from "next/link";

export function AttentionStrip({ items }: { items: { show: boolean; href: string; text: string }[] }) {
  const visible = items.filter((item) => item.show);
  if (visible.length === 0) return null;
  return (
    <div className="mb-6 flex flex-wrap gap-3">
      {visible.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className="inline-flex items-center gap-2.5 rounded-2xl bg-amber-50 px-4 py-2.5 text-sm font-medium text-amber-800 ring-1 ring-amber-600/20 transition hover:ring-amber-500/50"
        >
          <span className="h-2 w-2 animate-pulse rounded-full bg-amber-500" />
          {item.text}
          <span aria-hidden>→</span>
        </Link>
      ))}
    </div>
  );
}
