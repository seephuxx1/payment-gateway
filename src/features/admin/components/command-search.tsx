"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { searchAction } from "../actions/shell.actions";
import type { SearchHit } from "../services/shell.service";

/** Dispatch this on window to open the search from anywhere (the sidebar button does). */
export const OPEN_SEARCH_EVENT = "command-search:open";

export function CommandSearch() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [active, setActive] = useState(0);
  const [, startTransition] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((v) => !v);
      } else if (event.key === "Escape") setOpen(false);
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_SEARCH_EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_SEARCH_EVENT, onOpen);
    };
  }, []);

  useEffect(() => {
    if (open) setTimeout(() => input.current?.focus(), 0);
  }, [open]);

  function change(value: string) {
    setText(value);
    setActive(0);
    if (value.trim().length < 2) return setHits([]);
    startTransition(async () => setHits(await searchAction(value)));
  }

  function go(hit: SearchHit) {
    setOpen(false);
    setText("");
    setHits([]);
    router.push(hit.href);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="ค้นหา"
        className="flex h-9 w-9 items-center justify-center rounded-full text-black/55 ring-1 ring-black/10 transition hover:text-ink lg:hidden"
      >
        <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] fill-none stroke-current stroke-[1.7]" aria-hidden>
          <path d="m21 21-4.3-4.3M10.5 18a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15Z" strokeLinecap="round" />
        </svg>
      </button>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-[12vh]"
          role="dialog"
          aria-modal="true"
        >
          <button
            type="button"
            aria-label="ปิด"
            onClick={() => setOpen(false)}
            className="absolute inset-0 cursor-default backdrop-blur-md"
          />
          <div className="relative w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-lift ring-1 ring-black/10">
            <input
              ref={input}
              value={text}
              onChange={(e) => change(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") setActive((i) => Math.min(i + 1, hits.length - 1));
                if (e.key === "ArrowUp") setActive((i) => Math.max(i - 1, 0));
                if (e.key === "Enter" && hits[active]) go(hits[active]);
              }}
              placeholder="ค้นหาธุรกรรม ลูกค้า คำขอถอน (เลขที่ ชื่อ อ้างอิง)"
              className="h-14 w-full border-b border-black/[0.07] bg-transparent px-5 text-sm outline-none placeholder:text-black/35"
            />
            {text.trim().length >= 2 && hits.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-black/40">ไม่พบผลลัพธ์</p>
            ) : (
              <ul className="max-h-80 overflow-y-auto py-1">
                {hits.map((hit, index) => (
                  <li key={hit.href + index}>
                    <button
                      type="button"
                      onClick={() => go(hit)}
                      onMouseEnter={() => setActive(index)}
                      className={`flex w-full items-center gap-3 px-5 py-2.5 text-left text-sm ${index === active ? "bg-black/[0.06]" : ""}`}
                    >
                      <span className="w-16 shrink-0 text-[11px] text-black/35">{hit.type}</span>
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{hit.label}</span>
                        <span className="block truncate text-xs text-black/40">{hit.sub}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </>
  );
}
