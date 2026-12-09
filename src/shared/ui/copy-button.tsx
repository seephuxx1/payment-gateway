"use client";

import { useState } from "react";

export function CopyButton({ value, label = "คัดลอก" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(value);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className="rounded-lg border border-black/10 px-2.5 py-1 text-[11px] text-black/60 transition hover:border-black/25 hover:text-ink"
    >
      {copied ? "คัดลอกแล้ว ✓" : label}
    </button>
  );
}
