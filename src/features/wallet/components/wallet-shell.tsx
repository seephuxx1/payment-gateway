"use client";

import Link from "next/link";
import { customerLogout } from "@/features/auth/actions/customer-auth.actions";
import { bankName } from "@/features/banks";
import { formatBaht, formatDateTime } from "@/shared/utils/money";
import type { ReactNode } from "react";
import type { HistoryTone, WalletHistoryItem, WalletUser } from "../models/wallet.model";

const CHIP: Record<HistoryTone, { chip: string; dot: string }> = {
  green: { chip: "bg-emerald-50 text-emerald-700 ring-emerald-600/15", dot: "bg-emerald-500" },
  amber: { chip: "bg-amber-50 text-amber-700 ring-amber-600/15", dot: "bg-amber-500" },
  rose: { chip: "bg-rose-50 text-rose-700 ring-rose-600/15", dot: "bg-rose-500" },
  slate: { chip: "bg-black/[0.04] text-black/50 ring-black/10", dot: "bg-black/30" },
};

interface WalletShellProps {
  shopSlug: string;
  user: WalletUser;
  balanceSatang: number;
  history: WalletHistoryItem[];
  historyOnMobile: boolean;
  withdrawEnabled?: boolean;
  children: ReactNode;
}

export function WalletShell({
  shopSlug,
  user,
  balanceSatang,
  history,
  historyOnMobile,
  withdrawEnabled,
  children,
}: WalletShellProps) {
  return (
    <div
      className={`rise w-full space-y-4 lg:grid lg:items-start lg:gap-4 lg:space-y-0 ${
        history.length > 0 ? "max-w-md lg:max-w-4xl lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)]" : "max-w-md"
      }`}
    >
      <div className="space-y-4">
        <div className="surface-hero relative overflow-hidden rounded-3xl p-6 text-ink shadow-lift ring-1 ring-black/10">
          <div className="relative flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="truncate text-sm font-medium">
                {user.name}
                {user.username && <span className="ml-2 font-normal text-black/40">@{user.username}</span>}
              </div>
              <div className="mt-1 text-xs text-black/45">
                {bankName(user.bank)} •••• {user.accountTail}
              </div>
            </div>
            <form action={customerLogout.bind(null, shopSlug)}>
              <button
                type="submit"
                className="rounded-full bg-black/[0.08] px-3 py-1.5 text-xs text-black/70 transition hover:bg-black/[0.15] hover:text-ink"
              >
                ออกจากระบบ
              </button>
            </form>
          </div>
          <div className="relative mt-6 flex items-end justify-between gap-3">
            <div>
              <div className="text-xs tracking-wide text-black/45">เครดิตคงเหลือ</div>
              <div className="num mt-1 text-[40px] leading-none font-semibold">฿{formatBaht(balanceSatang)}</div>
            </div>
            {withdrawEnabled && (
              <Link
                href={`/s/${shopSlug}/withdraw`}
                className="rounded-full bg-black/[0.1] px-3.5 py-1.5 text-xs font-medium text-black/80 transition hover:bg-black/[0.18] hover:text-ink"
              >
                ถอนเครดิต
              </Link>
            )}
          </div>
        </div>

        {user.blocked && (
          <p className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 ring-1 ring-rose-100 ring-inset">
            บัญชีนี้ถูกระงับการทำรายการ กรุณาติดต่อร้าน
          </p>
        )}

        {children}
      </div>

      {history.length > 0 && (
        <div
          className={`overflow-hidden rounded-3xl bg-white shadow-soft ring-1 ring-black/[0.06] lg:flex lg:max-h-[calc(100vh-8rem)] lg:flex-col ${
            historyOnMobile ? "" : "hidden lg:flex"
          }`}
        >
          <h2 className="border-b border-black/[0.06] px-6 py-4 text-sm font-semibold">รายการล่าสุด</h2>
          <ul className="divide-y divide-black/[0.05] lg:overflow-y-auto">
            {history.map((h) => (
              <li key={h.key} className="flex items-center justify-between px-6 py-3.5 text-sm">
                <div>
                  <div className="num font-medium">
                    <span className={h.sign === "+" ? "text-emerald-400" : "text-black/70"}>{h.sign}</span>฿
                    {formatBaht(h.amountSatang)}
                  </div>
                  <div className="mt-0.5 text-xs text-black/40">
                    {h.title} · {formatDateTime(h.createdAt)}
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  {h.slipHref && (
                    <Link
                      href={h.slipHref}
                      className="text-xs text-black/50 underline underline-offset-4 hover:text-ink"
                    >
                      สลิป
                    </Link>
                  )}
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${CHIP[h.tone].chip}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${CHIP[h.tone].dot}`} />
                    {h.label}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
