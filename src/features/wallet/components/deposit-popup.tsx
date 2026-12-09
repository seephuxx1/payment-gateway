"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import type { SlipData } from "@/features/slips/models/slip.model";
import { PaymentSuccess } from "./payment-success";

interface DepositPopupProps {
  amountSatang: number;
  balanceSatang: number;
  depositId: number;
  paidAt: number;
  autoCloseSeconds: number;
  slip?: SlipData | null;
  onClose: () => void;
}

export function DepositPopup({
  amountSatang,
  balanceSatang,
  depositId,
  paidAt,
  autoCloseSeconds,
  slip = null,
  onClose,
}: DepositPopupProps) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    const original = document.title;
    document.title = "ได้รับเงินแล้ว";
    return () => {
      document.title = original;
    };
  }, []);

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <button
        type="button"
        aria-label="ปิด"
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-black/40 backdrop-blur-sm"
      />
      <div
        className={`rise relative max-h-full w-full max-w-sm overflow-y-auto ${
          slip ? "" : "overflow-hidden rounded-3xl bg-white shadow-lift ring-1 ring-black/[0.06]"
        }`}
      >
        <PaymentSuccess
          title="ได้รับเงินแล้ว"
          autoCloseText="ปิดอัตโนมัติ"
          doneLabel="ปิด"
          amountSatang={amountSatang}
          balanceSatang={balanceSatang}
          depositId={depositId}
          paidAt={paidAt}
          autoCloseSeconds={autoCloseSeconds}
          slip={slip}
          onDone={onClose}
        />
      </div>
    </div>,
    document.body,
  );
}
