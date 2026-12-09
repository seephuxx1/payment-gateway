"use client";

import { useSyncExternalStore } from "react";
import { Icon } from "./icons";

type Theme = "dark" | "light";

function subscribe(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

const current = (): Theme => (document.documentElement.dataset.theme === "light" ? "light" : "dark");

/** Flips between dark (default) and light, and remembers the choice on this device. */
export function ThemeToggle({ className = "" }: { className?: string }) {
  const theme = useSyncExternalStore(subscribe, current, () => "dark" as Theme);
  const next: Theme = theme === "dark" ? "light" : "dark";

  function flip() {
    const root = document.documentElement;
    root.classList.add("theme-switching");
    root.dataset.theme = next;
    try {
      localStorage.setItem("theme", next);
    } catch {
      /* private mode: the choice just will not persist */
    }
    setTimeout(() => root.classList.remove("theme-switching"), 350);
  }

  return (
    <button
      type="button"
      onClick={flip}
      aria-label={next === "light" ? "เปลี่ยนเป็นธีมสว่าง" : "เปลี่ยนเป็นธีมมืด"}
      title={next === "light" ? "ธีมสว่าง" : "ธีมมืด"}
      className={`flex h-9 w-9 items-center justify-center rounded-full border border-black/10 text-black/60 transition hover:border-black/25 hover:text-ink ${className}`}
    >
      <Icon name={next === "light" ? "sun" : "moon"} className="h-[18px] w-[18px]" />
    </button>
  );
}
