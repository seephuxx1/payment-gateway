"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  approveWithdrawalAction,
  markWithdrawalPaidAction,
  rejectWithdrawalAction,
  type WithdrawalActionResult,
} from "../actions/withdrawal.actions";
import { promptDialog } from "@/shared/ui/dialog";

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
          onClick={async () => {
            const note = await promptDialog({
              title: "ยืนยันว่าโอนเงินให้ลูกค้าแล้ว?",
              message: "ใช้เมื่อโอนเงินออกไปแล้วแต่ระบบยังไม่ยืนยันให้เอง",
              label: "หมายเหตุ (ไม่บังคับ)",
              placeholder: "เช่น เลขอ้างอิงสลิป",
              maxLength: 120,
              confirmLabel: "ยืนยันว่าโอนแล้ว",
            });
            if (note !== null) run(() => markWithdrawalPaidAction(id, note));
          }}
          className={`${btn} bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25`}
        >
          โอนแล้ว
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={async () => {
            const reason = await promptDialog({
              title: "ปฏิเสธคำขอถอน",
              message: "เครดิตจะถูกคืนให้ลูกค้าทันที",
              label: "เหตุผลที่ปฏิเสธ",
              placeholder: "เช่น ข้อมูลบัญชีไม่ตรง",
              required: true,
              minLength: 3,
              maxLength: 120,
              multiline: true,
              confirmLabel: "ปฏิเสธคำขอ",
              tone: "danger",
            });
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
