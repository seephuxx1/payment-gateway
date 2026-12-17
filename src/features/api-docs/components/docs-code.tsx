"use client";

import { useState } from "react";
import { copyText } from "@/shared/utils/clipboard";

function CopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        if (!(await copyText(value))) return;
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className="shrink-0 rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap text-black/50 transition hover:bg-black/[0.07] hover:text-ink"
    >
      {copied ? "คัดลอกแล้ว ✓" : "คัดลอก"}
    </button>
  );
}

export function CodeBlock({ code, label }: { code: string; label?: string }) {
  return (
    <div className="overflow-hidden rounded-2xl bg-(--code-bg) ring-1 ring-black/10">
      <div className="flex items-center justify-between gap-3 border-b border-black/[0.07] py-1.5 pr-2 pl-4">
        <span className="min-w-0 text-[11px] font-medium tracking-wide text-black/45">{label ?? "ตัวอย่าง"}</span>
        <CopyButton value={code} />
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-[13px] leading-6 text-black/85">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function CodeTabs({ tabs }: { tabs: { label: string; code: string }[] }) {
  const [active, setActive] = useState(0);
  const tab = tabs[active];
  return (
    <div className="overflow-hidden rounded-2xl bg-(--code-bg) ring-1 ring-black/10">
      <div className="flex items-center justify-between gap-3 border-b border-black/[0.07] pr-2 pl-2">
        <div className="flex gap-0.5" role="tablist">
          {tabs.map((item, index) => (
            <button
              key={item.label}
              type="button"
              role="tab"
              aria-selected={index === active}
              onClick={() => setActive(index)}
              className={`relative px-3 py-2.5 text-xs font-medium transition ${
                index === active ? "text-ink" : "text-black/45 hover:text-ink"
              }`}
            >
              {item.label}
              {index === active && (
                <span aria-hidden className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-ink" />
              )}
            </button>
          ))}
        </div>
        <CopyButton value={tab.code} />
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-[13px] leading-6 text-black/85">
        <code>{tab.code}</code>
      </pre>
    </div>
  );
}

export function CopyChip({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        if (!(await copyText(value))) return;
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      title="คัดลอก"
      className="group flex w-full items-center justify-between gap-3 rounded-xl bg-black/[0.04] px-3.5 py-2.5 text-left ring-1 ring-black/[0.06] transition hover:bg-black/[0.07]"
    >
      <span className="min-w-0">
        <span className="block text-[11px] text-black/45">{label}</span>
        <span className="block truncate font-mono text-[13px] font-medium">{value}</span>
      </span>
      <span className="shrink-0 text-[11px] text-black/40 group-hover:text-ink">{copied ? "คัดลอกแล้ว ✓" : "คัดลอก"}</span>
    </button>
  );
}
