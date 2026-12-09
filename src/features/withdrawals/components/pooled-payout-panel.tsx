"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { confirmDialog } from "@/shared/ui/dialog";
import { formatBaht, formatDateTime } from "@/shared/utils/money";
import {
  confirmContributionAction,
  setPoolingAction,
  type WithdrawalActionResult,
} from "../actions/withdrawal.actions";

export interface ContributionLine {
  id: number;
  payer: string;
  amountSatang: number;
  status: "pending" | "paid" | "expired" | "cancelled";
  createdAt: number;
  expiresAt: number;
}

interface Props {
  withdrawalId: number;
  netSatang: number;
  open: boolean;
  /** Whether staff may still change things (approved, and allowed to manage). */
  canManage: boolean;
  enabled: boolean;
  lines: ContributionLine[];
  now: number;
}

const STATE = {
  paid: { label: "ได้รับแล้ว", cls: "bg-emerald-500/15 text-emerald-400" },
  pending: { label: "รอผู้รับยืนยัน", cls: "bg-amber-500/15 text-amber-400" },
  expired: { label: "หมดเวลา", cls: "bg-black/[0.06] text-black/50" },
  cancelled: { label: "ยกเลิก", cls: "bg-black/[0.06] text-black/50" },
} as const;

export function PooledPayoutPanel({ withdrawalId, netSatang, open, canManage, enabled, lines, now }: Props) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const received = lines.filter((l) => l.status === "paid").reduce((sum, l) => sum + l.amountSatang, 0);
  const waiting = lines
    .filter((l) => l.status === "pending" && l.expiresAt >= now)
    .reduce((sum, l) => sum + l.amountSatang, 0);
  const percent = Math.min(100, Math.round((received / netSatang) * 100));

  function run(task: () => Promise<WithdrawalActionResult>) {
    setError(null);
    startTransition(async () => {
      const result = await task();
      if (!result.ok) setError(result.error);
      else router.refresh();
    });
  }

  async function confirmLine(line: ContributionLine) {
    const sure = await confirmDialog({
      title: `ยืนยันว่าผู้รับได้รับ ฿${formatBaht(line.amountSatang)} จาก ${line.payer}?`,
      message: "ปกติผู้ถอนเป็นคนกดยืนยันเอง ใช้เมื่อตรวจสอบกับธนาคารแล้วว่าเงินเข้าจริง เครดิตของผู้โอนจะเพิ่มทันที",
      confirmLabel: "ยืนยันรับเงิน",
    });
    if (sure) run(() => confirmContributionAction(line.id));
  }

  return (
    <div className="space-y-4 px-5 py-5">
      <div>
        <div className="flex items-baseline justify-between text-sm">
          <span className="text-black/50">รับจากผู้ฝากแล้ว</span>
          <span className="num font-semibold">
            ฿{formatBaht(received)} / ฿{formatBaht(netSatang)}
          </span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-black/[0.08]" aria-hidden>
          <div className="h-full rounded-full bg-emerald-500" style={{ width: `${percent}%` }} />
        </div>
        <div className="mt-1.5 text-xs text-black/45">
          {waiting > 0 ? `กำลังโอนมาอีก ฿${formatBaht(waiting)} · ` : ""}
          {open ? "เปิดรับยอดจากผู้ฝากอยู่" : "ยังไม่เปิดรับยอดจากผู้ฝาก"}
        </div>
      </div>

      {lines.length > 0 && (
        <ul className="divide-y divide-black/[0.06] rounded-xl ring-1 ring-black/[0.06]">
          {lines.map((line) => {
            const state = line.status === "pending" && line.expiresAt < now ? STATE.expired : STATE[line.status];
            const canConfirm = canManage && (line.status === "pending" || line.status === "expired");
            return (
              <li key={line.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <div>
                  <div className="font-medium">
                    {line.payer} · <span className="num">฿{formatBaht(line.amountSatang)}</span>
                  </div>
                  <div className="text-xs text-black/40">{formatDateTime(line.createdAt)}</div>
                </div>
                <div className="flex items-center gap-2">
                  {canConfirm && (
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => confirmLine(line)}
                      className="h-8 rounded-lg bg-ink px-3 text-xs font-medium text-white transition hover:opacity-85 disabled:opacity-50"
                    >
                      ยืนยันรับเงิน
                    </button>
                  )}
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${state.cls}`}>{state.label}</span>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {canManage && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-sm text-xs leading-relaxed text-black/40">
            {open
              ? "ปิดรับก่อนถึงจะกด “โอนแล้ว” เองได้ ยอดที่ผู้ฝากโอนไปแล้วจะถูกนับ เหลือเท่าไรโอนเองเท่านั้น"
              : enabled
                ? "เมื่อเปิดรับ ลูกค้าที่ฝากเงินจะเห็นบัญชีของผู้ถอนคนนี้ให้โอนเข้าโดยตรง"
                : "ต้องเปิด “ระดมยอดจากผู้ฝาก” ในหน้าตั้งค่าก่อน"}
          </p>
          {(open || enabled) && (
            <button
              type="button"
              disabled={pending}
              onClick={() => run(() => setPoolingAction(withdrawalId, !open))}
              className={`h-9 rounded-lg px-4 text-xs font-medium transition disabled:opacity-50 ${
                open ? "bg-black/[0.06] text-ink hover:bg-black/10" : "bg-ink text-white hover:opacity-85"
              }`}
            >
              {open ? "ปิดรับยอดจากผู้ฝาก" : "เปิดรับยอดจากผู้ฝาก"}
            </button>
          )}
        </div>
      )}
      {error && <p className="rounded-xl bg-rose-500/10 px-4 py-3 text-sm text-rose-300">{error}</p>}
    </div>
  );
}
