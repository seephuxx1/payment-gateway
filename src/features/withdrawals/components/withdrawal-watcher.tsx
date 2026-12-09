"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { fetchWithdrawalPulse } from "../actions/withdrawal.actions";

const POLL_MS = 8_000;

/** Watches for new requests while the page is open: pops a notice and refreshes the list when one arrives. */
export function WithdrawalWatcher({ newestId }: { newestId: number }) {
  const router = useRouter();
  const known = useRef(newestId);
  const [notice, setNotice] = useState<{ count: number } | null>(null);

  useEffect(() => {
    let stopped = false;
    let hideTimer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      if (document.hidden) return;
      try {
        const pulse = await fetchWithdrawalPulse(known.current);
        if (stopped || pulse.newCount === 0) return;
        known.current = pulse.newestId;
        setNotice({ count: pulse.newCount });
        router.refresh();
        clearTimeout(hideTimer);
        hideTimer = setTimeout(() => setNotice(null), 6_000);
      } catch {
        /* the next poll retries */
      }
    };
    const timer = setInterval(poll, POLL_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
      clearTimeout(hideTimer);
    };
  }, [router]);

  if (!notice) return null;
  return (
    <div
      role="status"
      className="rise fixed top-20 right-5 z-40 flex items-center gap-3 rounded-2xl border border-amber-400/30 bg-white px-4 py-3 text-sm shadow-lift"
    >
      <span className="radar radar-warn" aria-hidden>
        <i />
        <i />
        <b />
      </span>
      <span>มีคำขอถอนใหม่ {notice.count} รายการ</span>
      <button type="button" onClick={() => setNotice(null)} className="text-black/40 hover:text-ink" aria-label="ปิด">
        ✕
      </button>
    </div>
  );
}
