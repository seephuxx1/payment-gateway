"use client";

import { customerLogout } from "@/features/auth/actions/customer-auth.actions";
import { bankName } from "@/features/banks";
import type { DepositStatus } from "@/features/deposits";
import { formatBaht, formatDateTime } from "@/shared/utils/money";
import type { ReactNode } from "react";
import type { WalletHistoryItem, WalletUser } from "../models/wallet.model";

export const HISTORY_STATUS: Record<DepositStatus, { label: string; chip: string; dot: string }> = {
  paid: { label: "สำเร็จ", chip: "bg-emerald-50 text-emerald-700 ring-emerald-600/15", dot: "bg-emerald-500" },
  pending: { label: "รอโอน", chip: "bg-amber-50 text-amber-700 ring-amber-600/15", dot: "bg-amber-500" },
  expired: { label: "หมดอายุ", chip: "bg-black/[0.04] text-black/50 ring-black/10", dot: "bg-black/30" },
  cancelled: { label: "ยกเลิก", chip: "bg-black/[0.04] text-black/50 ring-black/10", dot: "bg-black/30" },
};

interface WalletShellProps {
  shopSlug: string;
  user: WalletUser;
  balanceSatang: number;
  history: WalletHistoryItem[];
  historyOnMobile: boolean;
  children: ReactNode;
}

export function WalletShell({ shopSlug, user, balanceSatang, history, historyOnMobile, children }: WalletShellProps) {
  return (
    <div
      className={`rise w-full space-y-4 lg:grid lg:items-start lg:gap-4 lg:space-y-0 ${
        history.length > 0 ? "max-w-md lg:max-w-4xl lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)]" : "max-w-md"
      }`}
    >
      <div className="space-y-4">
        <div className="relative overflow-hidden rounded-3xl bg-[#0b0b0f] p-6 text-white shadow-lift ring-1 ring-white/10">
          <div
            aria-hidden
            className="pointer-events-none absolute -top-24 -right-16 h-56 w-56 rounded-full bg-white/[0.12] blur-3xl"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute -bottom-28 -left-10 h-48 w-48 rounded-full bg-white/[0.06] blur-3xl"
          />
          <div className="relative flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="truncate text-sm font-medium">
                {user.name}
                {user.username && <span className="ml-2 font-normal text-white/40">@{user.username}</span>}
              </div>
              <div className="mt-1 text-xs text-white/45">
                {bankName(user.bank)} •••• {user.accountTail}
              </div>
            </div>
            <form action={customerLogout.bind(null, shopSlug)}>
              <button
                type="submit"
                className="rounded-full bg-white/[0.08] px-3 py-1.5 text-xs text-white/70 transition hover:bg-white/[0.15] hover:text-white"
              >
                ออกจากระบบ
              </button>
            </form>
          </div>
          <div className="relative mt-6 text-xs tracking-wide text-white/45">เครดิตคงเหลือ</div>
          <div className="num relative mt-1 text-[40px] leading-none font-semibold">฿{formatBaht(balanceSatang)}</div>
        </div>

        {children}
      </div>

      {history.length > 0 && (
        <div
          className={`overflow-hidden rounded-3xl bg-white shadow-soft ring-1 ring-black/[0.06] lg:flex lg:max-h-[calc(100vh-8rem)] lg:flex-col ${
            historyOnMobile ? "" : "hidden lg:flex"
          }`}
        >
          <h2 className="border-b border-black/[0.06] px-6 py-4 text-sm font-semibold">รายการฝากล่าสุด</h2>
          <ul className="divide-y divide-black/[0.05] lg:overflow-y-auto">
            {history.map((h) => (
              <li key={h.id} className="flex items-center justify-between px-6 py-3.5 text-sm">
                <div>
                  <div className="num font-medium">฿{formatBaht(h.amountSatang)}</div>
                  <div className="mt-0.5 text-xs text-black/40">{formatDateTime(h.createdAt)}</div>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${HISTORY_STATUS[h.status].chip}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${HISTORY_STATUS[h.status].dot}`} />
                  {HISTORY_STATUS[h.status].label}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
