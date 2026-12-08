"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { cancelDepositPanelAction, confirmDepositAction, type PaymentActionResult } from "../actions/payment.actions";

export function DepositActions({
  id,
  amountText,
  canConfirm,
}: {
  id: number;
  amountText: string;
  canConfirm: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(task: () => Promise<PaymentActionResult>, message: string) {
    if (!window.confirm(message)) return;
    setError(null);
    startTransition(async () => {
      const result = await task();
      if (!result.ok) setError(result.error);
      else router.refresh();
    });
  }

  return (
    <div className="space-y-3 px-5 py-4">
      <p className="text-xs leading-relaxed text-black/45">
        ใช้เมื่อเห็นว่าลูกค้าโอนแล้วแต่ระบบไม่จับคู่ให้ การยืนยันจะเติมเครดิตทันทีและบันทึกในประวัติกิจกรรม
      </p>
      <div className="flex flex-wrap gap-2">
        {canConfirm && (
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => confirmDepositAction(id), `ยืนยันว่าได้รับเงิน ${amountText} บาทแล้ว และเติมเครดิตให้ลูกค้า?`)}
            className="inline-flex h-10 items-center rounded-xl bg-ink px-4 text-sm font-medium text-white transition hover:opacity-85 disabled:opacity-50"
          >
            ยืนยันรับเงินเอง
          </button>
        )}
        <button
          type="button"
          disabled={pending}
          onClick={() => run(() => cancelDepositPanelAction(id), "ยกเลิกรายการนี้?")}
          className="inline-flex h-10 items-center rounded-xl border border-black/10 px-4 text-sm font-medium text-black/65 transition hover:border-rose-500/40 hover:text-rose-400 disabled:opacity-50"
        >
          ยกเลิกรายการ
        </button>
      </div>
      {error && (
        <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 ring-1 ring-rose-100 ring-inset">{error}</p>
      )}
    </div>
  );
}
