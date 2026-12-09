"use client";

import { useRouter } from "next/navigation";
import { useActionState, useState, useTransition } from "react";
import { btnPrimary, errorCls, inputCls, labelCls } from "@/shared/ui/styles";
import { adjustBalanceAction, blockCustomerAction } from "../actions/customer.actions";
import { confirmDialog } from "@/shared/ui/dialog";

export function CustomerActions({ userId, blocked }: { userId: number; blocked: boolean }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(adjustBalanceAction, null);
  const [direction, setDirection] = useState<"credit" | "debit">("credit");
  const [blocking, startTransition] = useTransition();

  return (
    <div className="space-y-4 px-5 py-4">
      <form action={action} className="space-y-3">
        <input type="hidden" name="userId" value={userId} />
        <input type="hidden" name="direction" value={direction} />
        <div className="flex gap-1 rounded-xl bg-black/[0.05] p-1 text-xs font-medium">
          {(["credit", "debit"] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setDirection(value)}
              className={`flex-1 rounded-lg py-1.5 transition ${direction === value ? "bg-ink text-white" : "text-black/55"}`}
            >
              {value === "credit" ? "เพิ่มเครดิต" : "หักเครดิต"}
            </button>
          ))}
        </div>
        <div>
          <label htmlFor="adj-amount" className={labelCls}>
            จำนวนเงิน (บาท)
          </label>
          <input
            id="adj-amount"
            name="amount"
            inputMode="decimal"
            required
            placeholder="เช่น 100"
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor="adj-reason" className={labelCls}>
            เหตุผล (บันทึกในประวัติกิจกรรม)
          </label>
          <input
            id="adj-reason"
            name="reason"
            required
            maxLength={120}
            placeholder="เช่น โบนัสโปรโมชัน, แก้ยอดผิด"
            className={inputCls}
          />
        </div>
        {state?.error && <p className={errorCls}>{state.error}</p>}
        {state?.ok && (
          <p className="rounded-xl bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-700 ring-1 ring-emerald-100 ring-inset">
            ปรับเครดิตแล้ว
          </p>
        )}
        <button
          type="submit"
          disabled={pending}
          className={btnPrimary}
          onClick={() => setTimeout(() => router.refresh(), 800)}
        >
          {pending ? "กำลังบันทึก…" : "บันทึกการปรับยอด"}
        </button>
      </form>

      <div className="border-t border-black/[0.06] pt-4">
        <button
          type="button"
          disabled={blocking}
          onClick={async () => {
            const sure = await confirmDialog(
              blocked
                ? { title: "ปลดระงับลูกค้าคนนี้?", message: "ลูกค้าจะฝากและถอนได้อีกครั้ง", confirmLabel: "ปลดระงับ" }
                : {
                    title: "ระงับลูกค้าคนนี้?",
                    message: "ลูกค้าจะฝากและถอนไม่ได้จนกว่าจะปลดระงับ",
                    confirmLabel: "ระงับ",
                    tone: "danger",
                  },
            );
            if (!sure) return;
            startTransition(async () => {
              await blockCustomerAction(userId, !blocked);
              router.refresh();
            });
          }}
          className={`text-sm underline underline-offset-4 ${blocked ? "text-emerald-400" : "text-black/50 hover:text-rose-400"}`}
        >
          {blocked ? "ปลดระงับลูกค้า" : "ระงับลูกค้า"}
        </button>
      </div>
    </div>
  );
}
