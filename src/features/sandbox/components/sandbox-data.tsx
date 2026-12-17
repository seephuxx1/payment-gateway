"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { bankName } from "@/features/banks";
import { confirmDialog } from "@/shared/ui/dialog";
import { Badge } from "@/shared/ui/panel";
import { btnGhost, errorCls, inputCls, noticeCls } from "@/shared/ui/styles";
import { formatBaht } from "@/shared/utils/money";
import {
  createTestDepositAction,
  createTestUserAction,
  creditTestUserAction,
  resetSandboxAction,
  sandboxWithdrawalAction,
  simulatePaidAction,
  type SandboxResult,
} from "../actions/sandbox.actions";
import type { SandboxSnapshot } from "../services/sandbox.service";

const DEPOSIT_TONE = { paid: "green", pending: "amber", expired: "slate", cancelled: "slate" } as const;
const DEPOSIT_LABEL = { paid: "ชำระแล้ว", pending: "รอชำระ", expired: "หมดอายุ", cancelled: "ยกเลิก" } as const;
const WITHDRAWAL_TONE = {
  pending: "amber",
  approved: "amber",
  paid: "green",
  rejected: "rose",
  cancelled: "slate",
} as const;
const WITHDRAWAL_LABEL = {
  pending: "รอตรวจ",
  approved: "อนุมัติแล้ว",
  paid: "โอนแล้ว",
  rejected: "ปฏิเสธ",
  cancelled: "ยกเลิก",
} as const;

const small = `${btnGhost} h-8 px-3 text-xs`;

export function SandboxData({ data, now }: { data: SandboxSnapshot; now: number }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [amounts, setAmounts] = useState<Record<number, string>>({});

  function run(task: () => Promise<SandboxResult>) {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const result = await task();
      if (!result.ok) setError(result.error);
      else {
        if (result.message) setNotice(result.message);
        router.refresh();
      }
    });
  }

  const amountFor = (userId: number, fallback: string) => Number(amounts[userId] ?? fallback);

  async function reset() {
    const sure = await confirmDialog({
      title: "ล้างข้อมูลทดสอบทั้งหมด?",
      message: "ผู้ใช้ รายการฝาก คำขอถอน และประวัติ webhook ทดสอบจะถูกลบ ส่วน test key และ endpoint ยังอยู่ ข้อมูลจริงของร้านไม่ถูกแตะ",
      confirmLabel: "ล้างข้อมูล",
      tone: "danger",
    });
    if (sure) run(resetSandboxAction);
  }

  return (
    <div className="space-y-6 px-5 py-5">
      {error && <p className={errorCls}>{error}</p>}
      {notice && <p className={noticeCls}>{notice}</p>}

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-sm font-semibold">ผู้ใช้ทดสอบ</h3>
          <button type="button" disabled={pending} onClick={() => run(createTestUserAction)} className={small}>
            + สร้างผู้ใช้ทดสอบ
          </button>
        </div>
        {data.users.length === 0 ? (
          <p className="rounded-xl bg-black/[0.03] px-4 py-5 text-center text-sm text-black/40">
            ยังไม่มีผู้ใช้ สร้างผ่าน API (POST /api/users) ด้วย test key หรือกดปุ่มด้านบน
          </p>
        ) : (
          <ul className="divide-y divide-black/[0.06] rounded-xl ring-1 ring-black/10">
            {data.users.map((user) => (
              <li key={user.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                <div className="min-w-0">
                  <div className="font-medium">
                    #{user.id} {user.name}
                  </div>
                  <div className="text-xs text-black/45">
                    {bankName(user.bank)} {user.accountNo} · เครดิต ฿{formatBaht(user.balanceSatang)}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={amounts[user.id] ?? "100"}
                    onChange={(e) => setAmounts((a) => ({ ...a, [user.id]: e.target.value }))}
                    inputMode="numeric"
                    aria-label="จำนวนเงิน (บาท)"
                    className={`${inputCls} num h-8 max-w-24 text-xs`}
                  />
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => run(() => createTestDepositAction(user.id, amountFor(user.id, "100")))}
                    className={small}
                  >
                    สร้างรายการฝาก
                  </button>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => run(() => creditTestUserAction(user.id, amountFor(user.id, "100")))}
                    className={small}
                  >
                    เติมเครดิตเลย
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h3 className="mb-2 text-sm font-semibold">รายการฝากทดสอบ</h3>
        {data.deposits.length === 0 ? (
          <p className="rounded-xl bg-black/[0.03] px-4 py-5 text-center text-sm text-black/40">ยังไม่มีรายการฝาก</p>
        ) : (
          <ul className="divide-y divide-black/[0.06] rounded-xl ring-1 ring-black/10">
            {data.deposits.map((deposit) => {
              const status = deposit.status === "pending" && deposit.expiresAt < now ? "expired" : deposit.status;
              return (
                <li key={deposit.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                  <div>
                    <div className="font-medium">
                      DP-{String(deposit.id).padStart(6, "0")} ·{" "}
                      <span className="num">฿{formatBaht(deposit.amountSatang)}</span>
                    </div>
                    <div className="text-xs text-black/45">
                      {deposit.userName}
                      {deposit.externalRef ? ` · ${deposit.externalRef}` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {status === "pending" && (
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => run(() => simulatePaidAction(deposit.id))}
                        className="h-8 rounded-lg bg-accent px-3 text-xs font-medium text-[#fff] transition hover:opacity-90 disabled:opacity-50"
                      >
                        จำลองเงินเข้า
                      </button>
                    )}
                    <Badge tone={DEPOSIT_TONE[status]}>{DEPOSIT_LABEL[status]}</Badge>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section>
        <h3 className="mb-2 text-sm font-semibold">คำขอถอนทดสอบ</h3>
        {data.withdrawals.length === 0 ? (
          <p className="rounded-xl bg-black/[0.03] px-4 py-5 text-center text-sm text-black/40">
            ยังไม่มีคำขอถอน เติมเครดิตให้ผู้ใช้ แล้วเรียก POST /api/withdrawals
          </p>
        ) : (
          <ul className="divide-y divide-black/[0.06] rounded-xl ring-1 ring-black/10">
            {data.withdrawals.map((w) => (
              <li key={w.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                <div>
                  <div className="font-medium">
                    WD-{String(w.id).padStart(6, "0")} · <span className="num">฿{formatBaht(w.amountSatang)}</span>
                  </div>
                  <div className="text-xs text-black/45">
                    {w.userName} · ต้องโอน ฿{formatBaht(w.netSatang)}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {w.status === "pending" && (
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => run(() => sandboxWithdrawalAction(w.id, "approve"))}
                      className={small}
                    >
                      อนุมัติ
                    </button>
                  )}
                  {(w.status === "pending" || w.status === "approved") && (
                    <>
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => run(() => sandboxWithdrawalAction(w.id, "pay"))}
                        className={small}
                      >
                        โอนแล้ว
                      </button>
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => run(() => sandboxWithdrawalAction(w.id, "reject"))}
                        className={small}
                      >
                        ปฏิเสธ
                      </button>
                    </>
                  )}
                  <Badge tone={WITHDRAWAL_TONE[w.status]}>{WITHDRAWAL_LABEL[w.status]}</Badge>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="border-t border-black/[0.06] pt-4">
        <button
          type="button"
          disabled={pending}
          onClick={reset}
          className="text-xs text-black/45 underline underline-offset-4 hover:text-rose-500"
        >
          ล้างข้อมูลทดสอบทั้งหมด
        </button>
      </div>
    </div>
  );
}
