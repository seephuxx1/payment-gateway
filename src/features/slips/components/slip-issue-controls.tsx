"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { confirmDialog, promptDialog } from "@/shared/ui/dialog";
import { btnGhost } from "@/shared/ui/styles";
import { issueSlipAction, revokeSlipAction } from "../actions/slip.actions";

/** Staff controls for shops that issue slips by hand: give the customer the slip, or take it back. */
export function SlipIssueControls({ depositId, issued }: { depositId: number; issued: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  async function issue() {
    const memo = await promptDialog({
      title: "ออกสลิปให้ลูกค้า",
      message: "ลูกค้าจะเห็นสลิปนี้ในหน้ากระเป๋าและเปิดลิงก์สลิปได้ทันที",
      label: "บันทึกช่วยจำบนสลิป (ไม่บังคับ)",
      placeholder: "เช่น ค่าสินค้า",
      maxLength: 60,
      confirmLabel: "ออกสลิป",
    });
    if (memo === null) return;
    setError(null);
    startTransition(async () => {
      const result = await issueSlipAction(depositId, memo);
      if (!result.ok) setError(result.error);
      else router.refresh();
    });
  }

  async function revoke() {
    const sure = await confirmDialog({
      title: "ถอนสลิปนี้?",
      message: "ลูกค้าจะมองไม่เห็นสลิปนี้อีก และลิงก์สลิปที่เคยส่งไปจะเปิดไม่ได้",
      confirmLabel: "ถอนสลิป",
      tone: "danger",
    });
    if (!sure) return;
    startTransition(async () => {
      await revokeSlipAction(depositId);
      router.refresh();
    });
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap justify-center gap-2">
        {!issued ? (
          <button
            type="button"
            disabled={pending}
            onClick={issue}
            className={`${btnGhost} h-9 bg-ink px-4 text-xs text-white`}
          >
            ออกสลิปให้ลูกค้า
          </button>
        ) : (
          <button type="button" disabled={pending} onClick={revoke} className={`${btnGhost} h-9 px-3 text-xs`}>
            ถอนสลิป
          </button>
        )}
      </div>
      {error && <p className="text-center text-xs text-rose-400">{error}</p>}
    </div>
  );
}
