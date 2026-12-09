"use client";

import { useEffect, useRef, useState } from "react";
import { PaymentSlip } from "@/features/slips/components/payment-slip";
import { SaveSlipButton } from "@/features/slips/components/save-slip-button";
import type { SlipData } from "@/features/slips/models/slip.model";
import { copyText } from "@/shared/utils/clipboard";
import { formatBaht, formatDateTime } from "@/shared/utils/money";

interface PaymentSuccessProps {
  amountSatang: number;
  balanceSatang: number;
  depositId: number;
  paidAt: number;
  autoCloseSeconds: number;
  onDone: () => void;
  title?: string;
  autoCloseText?: string;
  doneLabel?: string;
  /** When the shop issues slips, the receipt for this payment replaces the plain summary. */
  slip?: SlipData | null;
}

function formatReference(depositId: number): string {
  return `DP-${String(depositId).padStart(6, "0")}`;
}

export function PaymentSuccess({
  amountSatang,
  balanceSatang,
  depositId,
  paidAt,
  autoCloseSeconds,
  onDone,
  title = "ชำระเงินสำเร็จ",
  autoCloseText = "กลับสู่หน้าฝากเงินอัตโนมัติ",
  doneLabel = "กลับทันที",
  slip = null,
}: PaymentSuccessProps) {
  const onDoneRef = useRef(onDone);
  const [linkCopied, setLinkCopied] = useState(false);

  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  // With a slip on screen the customer needs time to look at it and save it, so it stays until they close it.
  const hasSlip = slip !== null;
  useEffect(() => {
    if (hasSlip) return;
    const timer = setTimeout(() => onDoneRef.current(), autoCloseSeconds * 1000);
    return () => clearTimeout(timer);
  }, [autoCloseSeconds, hasSlip]);

  if (slip) {
    return (
      <div role="status" aria-live="polite" className="space-y-4 p-4">
        <PaymentSlip id="slip-print" data={slip} />
        <div className="flex flex-wrap items-center justify-center gap-2">
          <SaveSlipButton data={slip} primary />
          {slip.token && (
            <button
              type="button"
              onClick={async () => {
                if (!(await copyText(`${window.location.origin}/slip/${slip.token}`))) return;
                setLinkCopied(true);
                setTimeout(() => setLinkCopied(false), 1500);
              }}
              className="inline-flex h-9 items-center rounded-xl border border-black/10 px-3 text-xs font-medium text-black/65 transition hover:border-black/25 hover:text-ink"
            >
              {linkCopied ? "คัดลอกลิงก์แล้ว ✓" : "คัดลอกลิงก์สลิป"}
            </button>
          )}
          <button
            type="button"
            onClick={onDone}
            className="inline-flex h-9 items-center rounded-xl bg-ink px-4 text-xs font-medium text-white transition hover:opacity-90"
          >
            {doneLabel}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative overflow-hidden" role="status" aria-live="polite">
      <div className="relative px-6 pt-9 pb-6 text-center">
        <div className="relative mx-auto flex h-20 w-20 items-center justify-center">
          <span aria-hidden className="success-ripple absolute inset-0 rounded-full bg-emerald-400/30" />
          <span
            aria-hidden
            className="success-pop absolute inset-0 rounded-full bg-emerald-50 ring-1 ring-emerald-200/70"
          />
          <svg viewBox="0 0 56 56" className="relative h-14 w-14 fill-none" aria-hidden>
            <circle
              className="success-ring stroke-emerald-500"
              cx="28"
              cy="28"
              r="25"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <path
              className="success-check stroke-emerald-600"
              d="M17.5 29l7 7 14-15"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>

        <h1 className="mt-5 text-lg font-semibold tracking-tight">{title}</h1>
        <p className="mt-1 text-sm text-black/45">เพิ่มเครดิตเข้าบัญชีของคุณเรียบร้อยแล้ว</p>

        <div className="num mt-5 text-[44px] leading-none font-semibold text-ink">
          <span className="mr-1 text-2xl font-medium text-emerald-600">+</span>฿{formatBaht(amountSatang)}
        </div>
      </div>

      <div className="relative mx-6 border-t border-dashed border-black/15" />

      <dl className="relative space-y-3 px-6 py-5 text-sm">
        <div className="flex justify-between gap-4">
          <dt className="text-black/45">เครดิตคงเหลือ</dt>
          <dd className="num font-semibold text-ink">฿{formatBaht(balanceSatang)}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-black/45">วันและเวลา</dt>
          <dd className="font-medium text-ink">{formatDateTime(paidAt)}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-black/45">เลขอ้างอิง</dt>
          <dd className="font-mono font-medium text-ink">{formatReference(depositId)}</dd>
        </div>
      </dl>

      <div className="relative bg-black/[0.025] px-6 py-4">
        <div className="h-0.5 overflow-hidden rounded-full bg-black/[0.07]" aria-hidden>
          <div
            className="success-drain h-full w-full rounded-full bg-ink/70"
            style={{ ["--duration" as string]: `${autoCloseSeconds}s` }}
          />
        </div>
        <p className="mt-3 text-center text-xs text-black/40">
          {autoCloseText} ·{" "}
          <button
            type="button"
            onClick={onDone}
            className="font-medium text-black/60 underline decoration-black/20 underline-offset-4 transition hover:text-ink hover:decoration-ink"
          >
            {doneLabel}
          </button>
        </p>
      </div>
    </div>
  );
}
