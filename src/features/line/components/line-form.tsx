"use client";

import { useState, useTransition } from "react";
import type { ActionState } from "@/features/auth/responses/auth.response";
import { btnGhost, btnPrimary, errorCls } from "@/shared/ui/styles";
import { disconnectLine, saveLineCurl } from "../actions/line.actions";
import { confirmDialog } from "@/shared/ui/dialog";

export function LineForm({ connected, receiverId }: { connected: boolean; receiverId: number }) {
  const [state, setState] = useState<ActionState>(null);
  const [pending, startTransition] = useTransition();
  const [value, setValue] = useState("");

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await saveLineCurl(null, formData);
      setState(result);
      if (result?.ok) setValue("");
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <input type="hidden" name="receiverId" value={receiverId} />
      <textarea
        name="curl"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        rows={4}
        spellCheck={false}
        autoComplete="off"
        placeholder="วาง cURL ที่นี่ (curl '...getRecentMessagesV2' ...)"
        className="w-full rounded-xl border border-black/10 bg-white px-3.5 py-3 font-mono text-xs text-ink outline-none transition placeholder:text-black/30 hover:border-black/20 focus:border-black/50 focus:ring-4 focus:ring-black/5"
      />

      {state?.error && (
        <p role="alert" className={errorCls}>
          {state.error}
        </p>
      )}
      {state?.ok && (
        <p
          role="status"
          className="rounded-xl bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-700 ring-1 ring-inset ring-emerald-100"
        >
          บันทึกแล้ว — ระบบจะเริ่มอ่านข้อความภายในไม่กี่วินาที (รีเฟรชหน้านี้เพื่อดูสถานะ)
        </p>
      )}

      <div className="flex items-center gap-2">
        <button type="submit" disabled={pending || !value.trim()} className={`${btnPrimary} sm:w-auto`}>
          {pending ? "กำลังบันทึก…" : connected ? "อัปเดต session" : "เชื่อมต่อ Payment"}
        </button>
        {connected && (
          <button
            type="button"
            disabled={pending}
            onClick={async () => {
              const sure = await confirmDialog({
                title: "ยกเลิกการเชื่อมต่อ?",
                message: "ระบบจะหยุดตรวจเงินเข้าของบัญชีนี้ จนกว่าจะวาง cURL เชื่อมต่อใหม่",
                confirmLabel: "ยกเลิกการเชื่อมต่อ",
                tone: "danger",
              });
              if (!sure) return;
              startTransition(async () => {
                await disconnectLine(receiverId);
                setState(null);
              });
            }}
            className={btnGhost}
          >
            ยกเลิกการเชื่อมต่อ
          </button>
        )}
      </div>
    </form>
  );
}
