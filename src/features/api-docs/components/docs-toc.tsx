"use client";

import { useEffect, useState } from "react";

export function DocsToc({ items }: { items: [string, string][] }) {
  const [active, setActive] = useState(items[0]?.[0] ?? "");

  useEffect(() => {
    const targets = items.map(([id]) => document.getElementById(id)).filter((el): el is HTMLElement => el !== null);
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: "-10% 0px -75% 0px" },
    );
    targets.forEach((target) => observer.observe(target));
    return () => observer.disconnect();
  }, [items]);

  return (
    <>
      <nav className="sticky top-6 hidden xl:col-start-2 xl:row-start-1 xl:block" aria-label="สารบัญ">
        <div className="mb-3 px-3 text-[11px] font-semibold tracking-wider text-black/40">ในหน้านี้</div>
        <ul className="space-y-0.5 border-l border-black/10 text-sm">
          {items.map(([id, label]) => (
            <li key={id}>
              <a
                href={`#${id}`}
                aria-current={active === id ? "true" : undefined}
                className={`-ml-px block border-l-2 px-3 py-1.5 transition ${
                  active === id
                    ? "border-ink font-medium text-ink"
                    : "border-transparent text-black/50 hover:border-black/25 hover:text-ink"
                }`}
              >
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <nav className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 xl:hidden" aria-label="สารบัญ">
        {items.map(([id, label]) => (
          <a
            key={id}
            href={`#${id}`}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs transition ${
              active === id ? "bg-ink font-medium text-white" : "bg-black/[0.05] text-black/60 hover:text-ink"
            }`}
          >
            {label}
          </a>
        ))}
      </nav>
    </>
  );
}
