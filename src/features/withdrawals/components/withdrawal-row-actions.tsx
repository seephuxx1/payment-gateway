"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  approveWithdrawalAction,
  markWithdrawalPaidAction,
  rejectWithdrawalAction,
  type WithdrawalActionResult,
} from "../actions/withdrawal.actions";

export function WithdrawalRowActions({ id, status }: { id: number; status: "pending" | "approved" }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(task: () => Promise<WithdrawalActionResult>) {
    setError(null);
    startTransition(async () => {
      const result = await task();
      if (!result.ok) setError(result.error);
      else router.refresh();
    });
  }

  const btn = "h-8 rounded-lg px-3 text-xs font-medium transition disabled:opacity-50";
  return (
    <div className="flex flex-col items-end gap-1.5">
      <div className="flex flex-wrap justify-end gap-1.5">
        {status === "pending" && (
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => approveWithdrawalAction(id))}
            className={`${btn} bg-ink text-white hover:opacity-85`}
          >
            อนุมัติ
          </button>
        )}
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            const note = window.prompt("ยืนยันว่าโอนเงินให้ลูกค้าแล้ว? (ใส่หมายเหตุได้ เช่น เลขอ้างอิงสลิป)", "");
            if (note !== null) run(() => markWithdrawalPaidAction(id, note));
          }}
          className={`${btn} bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25`}
        >
          โอนแล้ว
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            const reason = window.prompt("เหตุผลที่ปฏิเสธ (จะคืนเครดิตให้ลูกค้า)", "");
            if (reason !== null) run(() => rejectWithdrawalAction(id, reason));
          }}
          className={`${btn} text-black/55 ring-1 ring-black/10 hover:text-rose-400`}
        >
          ปฏิเสธ
        </button>
      </div>
      {error && <span className="text-[11px] text-rose-400">{error}</span>}
    </div>
  );
}
