import Link from "next/link";
import { ROUTES } from "@/config/constants";
import { bankName } from "@/features/banks";
import type { MerchantMoneyCheck } from "@/features/line";
import { LINE_POLL_INTERVAL_MS } from "@/config/constants";
import { Card } from "@/shared/ui/panel";
import { formatDateTime } from "@/shared/utils/money";
import { ScanBar } from "./scan-bar";

const RADAR = { green: "radar-ok", amber: "radar-warn", rose: "radar-bad", slate: "radar-off" } as const;
const DOT = { green: "bg-emerald-500", amber: "bg-amber-500", rose: "bg-rose-500", slate: "bg-black/30" } as const;

export function MoneyCheckCard({ check }: { check: MerchantMoneyCheck }) {
  return (
    <Card title="ตัวตรวจเงินเข้า" className="flex flex-col">
      {check.kind === "healthy" && <ScanBar seconds={LINE_POLL_INTERVAL_MS / 1000} />}
      <div className="flex items-start gap-3 px-5 pt-4">
        <span className={`radar ${RADAR[check.tone]} mt-1`} aria-hidden>
          <i />
          <i />
          <b />
        </span>
        <div className="min-w-0">
          <div className="text-sm font-medium">{check.label}</div>
          <div className="mt-0.5 text-xs leading-relaxed text-black/45">{check.detail}</div>
        </div>
      </div>

      {check.accounts.length > 0 && (
        <ul className="mt-4 divide-y divide-black/[0.05] px-5 text-sm">
          {check.accounts.map((account) => (
            <li key={account.receiverId} className="flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <div className="truncate font-medium">{account.label}</div>
                <div className="truncate text-xs text-black/40">
                  {bankName(account.bank)} •••• {account.accountNo.slice(-4)}
                  {!account.active && " · ปิดใช้งาน"}
                </div>
              </div>
              <span className="flex shrink-0 items-center gap-1.5 text-xs text-black/55">
                <span className={`h-2 w-2 rounded-full ${DOT[account.check.tone]}`} />
                {account.check.kind === "not_connected"
                  ? "ไม่ได้เชื่อม"
                  : account.check.kind === "healthy"
                    ? "ปกติ"
                    : account.check.label}
              </span>
            </li>
          ))}
        </ul>
      )}

      <dl className="mt-2 divide-y divide-black/[0.05] px-5 text-sm">
        <div className="flex justify-between gap-4 py-2.5">
          <dt className="shrink-0 text-black/45">ตรวจล่าสุด</dt>
          <dd className="truncate text-right font-medium">
            {check.lastPollAt ? formatDateTime(check.lastPollAt) : "—"}
          </dd>
        </div>
        <div className="flex justify-between gap-4 py-2.5">
          <dt className="shrink-0 text-black/45">เงินเข้าล่าสุด</dt>
          <dd className="truncate text-right font-medium">
            {check.lastDepositAt ? formatDateTime(check.lastDepositAt) : "—"}
          </dd>
        </div>
      </dl>
      <div className="mt-auto px-5 py-4">
        <Link
          href={ROUTES.adminAccounts}
          className="text-xs font-medium text-black/55 underline underline-offset-4 hover:text-ink"
        >
          จัดการบัญชีรับเงินและการเชื่อมต่อ
        </Link>
      </div>
    </Card>
  );
}
