"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { DEPOSIT_TTL_MS } from "@/config/constants";
import { customerLogout } from "@/features/auth/actions/customer-auth.actions";
import { bankName } from "@/features/banks";
import { btnGhost, btnPrimary, errorCls, labelCls, noticeCls, warnCls } from "@/shared/ui/styles";
import { formatBaht, formatDateTime } from "@/shared/utils/money";
import type { DepositStatus } from "@/features/deposits";
import { PaymentSuccess } from "./payment-success";
import { cancelMyDeposit, createMyDeposit, pollMyDeposit, simulateMyTransfer } from "../actions/wallet.actions";
import type { DepositInfo, WalletFlowProps, WalletStep } from "../models/wallet.model";

const TTL_SEC = DEPOSIT_TTL_MS / 1000;
const QUICK_AMOUNTS = [100, 300, 500, 1000];
const POLL_INTERVAL_MS = 3000;
const SUCCESS_AUTO_CLOSE_SECONDS = 8;

const HISTORY_STATUS: Record<DepositStatus, { label: string; chip: string; dot: string }> = {
  paid: { label: "สำเร็จ", chip: "bg-emerald-50 text-emerald-700 ring-emerald-600/15", dot: "bg-emerald-500" },
  pending: { label: "รอโอน", chip: "bg-amber-50 text-amber-700 ring-amber-600/15", dot: "bg-amber-500" },
  expired: { label: "หมดอายุ", chip: "bg-black/[0.04] text-black/50 ring-black/10", dot: "bg-black/30" },
  cancelled: { label: "ยกเลิก", chip: "bg-black/[0.04] text-black/50 ring-black/10", dot: "bg-black/30" },
};

export function WalletFlow({ user, receiver, initialDeposit, history, showSimulate }: WalletFlowProps) {
  const router = useRouter();
  const [step, setStep] = useState<WalletStep>(initialDeposit ? "pay" : "amount");
  const [deposit, setDeposit] = useState<DepositInfo | null>(initialDeposit);

  const [liveBalance, setLiveBalance] = useState<number | null>(null);
  const balance = liveBalance ?? user.balanceSatang;
  const [amount, setAmount] = useState("100");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [now, setNow] = useState(0);
  const [copied, setCopied] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [paidAt, setPaidAt] = useState(0);

  useEffect(() => {
    if (step !== "pay" || !deposit) return;
    let stopped = false;
    const timer = setInterval(async () => {
      const r = await pollMyDeposit(deposit.id);
      if (stopped || !r.ok) return;
      setLiveBalance(r.balanceSatang);
      if (r.status === "paid") {
        setPaidAt(Date.now());
        setStep("done");
      } else if (r.status === "expired") setStep("expired");
      else if (r.status === "cancelled") {
        setDeposit(null);
        setStep("amount");
        setNotice("รายการนี้ถูกยกเลิกแล้ว");
        router.refresh();
      }
    }, POLL_INTERVAL_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [step, deposit, router]);

  useEffect(() => {
    if (step !== "pay") return;
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [step]);

  const remainingSec =
    step === "pay" && deposit && now ? Math.max(0, Math.floor((deposit.expiresAt - now) / 1000)) : null;

  function onSubmitAmount(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const r = await createMyDeposit(Number(amount));
      if (!r.ok) return setError(r.error);
      setDeposit(r.deposit);
      setNow(0);
      setStep("pay");
    });
  }

  function onSimulate() {
    if (!deposit) return;
    startTransition(async () => {
      const r = await simulateMyTransfer(deposit.id);
      setNotice(`[dev] จำลองเงินเข้า → ${r.message}`);
    });
  }

  async function copyAmount() {
    if (!deposit) return;
    await navigator.clipboard.writeText((deposit.payAmountSatang / 100).toFixed(2));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  function onCancel() {
    if (!deposit) return;
    startTransition(async () => {
      const result = await cancelMyDeposit(deposit.id);
      setConfirmCancel(false);
      if (!result.ok) return setError(result.error);
      router.refresh();
      setError(null);
      setDeposit(null);
      setStep("amount");
      setNotice("ยกเลิกรายการแล้ว");
    });
  }

  function again() {
    router.refresh();
    setError(null);
    setNotice(null);
    setDeposit(null);
    setStep("amount");
  }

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
            <form action={customerLogout}>
              <button
                type="submit"
                className="rounded-full bg-white/[0.08] px-3 py-1.5 text-xs text-white/70 transition hover:bg-white/[0.15] hover:text-white"
              >
                ออกจากระบบ
              </button>
            </form>
          </div>
          <div className="relative mt-6 text-xs tracking-wide text-white/45">เครดิตคงเหลือ</div>
          <div className="num relative mt-1 text-[40px] leading-none font-semibold">฿{formatBaht(balance)}</div>
        </div>

        <div
          className={`rounded-3xl bg-white shadow-soft ring-1 ring-black/[0.06] ${step === "done" ? "overflow-hidden" : "p-6"}`}
        >
          {notice && <p className={`${noticeCls} mb-4`}>{notice}</p>}
          {error && <p className={`${errorCls} mb-4`}>{error}</p>}

          {step === "amount" && (
            <form onSubmit={onSubmitAmount} className="space-y-5">
              <h1 className="text-lg font-semibold tracking-tight">ฝากเงิน</h1>
              {!receiver && <p className={warnCls}>ระบบยังไม่พร้อมรับฝากเงิน กรุณาติดต่อผู้ดูแล</p>}
              <div>
                <label htmlFor="amount" className={labelCls}>
                  จำนวนเงิน (บาท)
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-xl text-black/30">
                    ฿
                  </span>
                  <input
                    id="amount"
                    type="number"
                    inputMode="numeric"
                    min={10}
                    max={50000}
                    step={1}
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="num h-16 w-full rounded-2xl border border-black/10 bg-white pr-4 pl-10 text-3xl font-semibold text-ink outline-none transition hover:border-black/20 focus:border-black/50 focus:ring-4 focus:ring-black/5"
                  />
                </div>
                <div className="mt-3 grid grid-cols-4 gap-2">
                  {QUICK_AMOUNTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setAmount(String(q))}
                      aria-pressed={amount === String(q)}
                      className={`num h-10 rounded-xl text-sm font-medium transition ${
                        amount === String(q)
                          ? "bg-ink text-white"
                          : "bg-black/[0.04] text-black/60 hover:bg-black/[0.08] hover:text-ink"
                      }`}
                    >
                      {q.toLocaleString("en-US")}
                    </button>
                  ))}
                </div>
                <p className="mt-2.5 text-xs text-black/40">ขั้นต่ำ ฿10 · สูงสุด ฿50,000</p>
              </div>
              <button type="submit" disabled={pending || !receiver} className={btnPrimary}>
                {pending ? "กำลังสร้างรายการ…" : "ไปหน้าโอนเงิน"}
              </button>
            </form>
          )}

          {step === "pay" && deposit && receiver && (
            <div className="space-y-5">
              <h1 className="text-lg font-semibold tracking-tight">โอนเงินตามยอดนี้</h1>

              <div className="relative rounded-2xl bg-black/[0.03] p-5 text-center ring-1 ring-black/[0.05]">
                <div className="text-xs text-black/50">
                  {deposit.matchBy === "sender" ? "ยอดที่ต้องโอน" : "ยอดที่ต้องโอน (ต้องตรงทุกสตางค์)"}
                </div>
                <div className="num mt-2 text-[44px] leading-none font-semibold text-ink">
                  ฿{formatBaht(deposit.payAmountSatang)}
                </div>
                <button
                  type="button"
                  onClick={copyAmount}
                  className="mt-3 inline-flex h-8 items-center rounded-full bg-white px-3.5 text-xs font-medium text-black/60 shadow-soft ring-1 ring-black/[0.06] transition hover:text-ink"
                >
                  {copied ? "คัดลอกแล้ว ✓" : "คัดลอกยอด"}
                </button>

                <div aria-hidden className="mt-5 border-t border-dashed border-black/15" />
                <dl className="mt-4 space-y-2.5 text-left text-sm">
                  <Row label="ธนาคาร" value={bankName(receiver.bank)} />
                  <Row label="เลขที่บัญชี" value={receiver.accountNo} mono />
                  <Row label="ชื่อบัญชี" value={receiver.accountName} />
                </dl>
              </div>

              {deposit.matchBy === "sender" ? (
                <p className="rounded-xl bg-sky-50 px-3.5 py-2.5 text-center text-xs leading-relaxed text-sky-800 ring-1 ring-inset ring-sky-100">
                  โอนจากบัญชีของคุณเท่านั้น: {bankName(user.bank)} •••• {user.accountTail} ({user.name})
                  <br />
                  ระบบจะเพิ่มเครดิตให้อัตโนมัติเมื่อได้รับเงิน
                </p>
              ) : (
                <p className="text-center text-xs text-black/45">
                  โอนให้ตรงยอดด้านบนเท่านั้น ระบบจะเพิ่มเครดิตให้อัตโนมัติเมื่อได้รับเงิน
                </p>
              )}

              <div>
                <div className="flex items-center justify-between text-sm text-black/50">
                  <span className="inline-flex items-center gap-2">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-amber-500" />
                    รอรับเงิน…
                  </span>
                  {remainingSec !== null && (
                    <span className="num font-mono text-ink">
                      {String(Math.floor(remainingSec / 60)).padStart(2, "0")}:
                      {String(remainingSec % 60).padStart(2, "0")}
                    </span>
                  )}
                </div>
                <div className="mt-2 h-1 overflow-hidden rounded-full bg-black/[0.06]" aria-hidden>
                  <div
                    className="h-full rounded-full bg-ink transition-[width] duration-1000 ease-linear"
                    style={{ width: `${remainingSec === null ? 100 : Math.min(100, (remainingSec / TTL_SEC) * 100)}%` }}
                  />
                </div>
              </div>

              <div className="border-t border-black/[0.06] pt-4">
                {confirmCancel ? (
                  <div className="space-y-3">
                    <p className="text-center text-xs text-black/50">ยืนยันยกเลิกรายการนี้? หากโอนเงินไปแล้ว กรุณาอย่ายกเลิก</p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmCancel(false)}
                        disabled={pending}
                        className={`${btnGhost} w-full`}
                      >
                        ไม่ยกเลิก
                      </button>
                      <button
                        type="button"
                        onClick={onCancel}
                        disabled={pending}
                        className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-rose-600 px-4 text-sm font-medium text-white transition hover:bg-rose-700 disabled:opacity-50"
                      >
                        {pending ? "กำลังยกเลิก…" : "ยืนยันยกเลิก"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmCancel(true)}
                    disabled={pending}
                    className="w-full rounded-xl py-2 text-sm text-black/45 transition hover:text-rose-600 disabled:opacity-50"
                  >
                    ยกเลิกรายการ
                  </button>
                )}
              </div>

              {showSimulate && (
                <div className="rounded-xl border border-dashed border-black/15 p-3 text-center">
                  <button
                    type="button"
                    onClick={onSimulate}
                    disabled={pending}
                    className="text-xs text-black/45 underline underline-offset-4 disabled:opacity-60"
                  >
                    [dev/แอดมิน] จำลองว่าเงินเข้าแล้ว (ไม่มีเงินจริง)
                  </button>
                </div>
              )}
            </div>
          )}

          {step === "done" && deposit && (
            <PaymentSuccess
              amountSatang={deposit.payAmountSatang}
              balanceSatang={balance}
              depositId={deposit.id}
              paidAt={paidAt}
              autoCloseSeconds={SUCCESS_AUTO_CLOSE_SECONDS}
              onDone={again}
            />
          )}

          {step === "expired" && (
            <div className="space-y-4 py-2 text-center">
              <h1 className="text-lg font-semibold tracking-tight">รายการหมดอายุ</h1>
              <p className="text-sm text-black/50">ไม่พบเงินเข้าภายในเวลาที่กำหนด หากโอนไปแล้วให้แจ้งผู้ดูแลตรวจสอบ</p>
              <button type="button" onClick={again} className={btnPrimary}>
                สร้างรายการใหม่
              </button>
            </div>
          )}
        </div>
      </div>

      {history.length > 0 && (
        <div
          className={`overflow-hidden rounded-3xl bg-white shadow-soft ring-1 ring-black/[0.06] lg:flex lg:max-h-[calc(100vh-8rem)] lg:flex-col ${
            step === "amount" ? "" : "hidden lg:flex"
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

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-black/45">{label}</dt>
      <dd className={`text-right font-medium text-ink ${mono ? "font-mono" : ""}`}>{value}</dd>
    </div>
  );
}
