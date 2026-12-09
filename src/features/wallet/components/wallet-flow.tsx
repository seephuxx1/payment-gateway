"use client";

import { copyText } from "@/shared/utils/clipboard";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { DEPOSIT_TTL_MS } from "@/config/constants";
import { bankName } from "@/features/banks";
import { btnGhost, btnPrimary, errorCls, inputCls, labelCls, noticeCls, warnCls } from "@/shared/ui/styles";
import { formatBaht } from "@/shared/utils/money";
import type { SlipData } from "@/features/slips/models/slip.model";
import { PaymentSuccess } from "./payment-success";
import { WalletShell } from "./wallet-shell";
import { cancelMyDeposit, createMyDeposit, pollMyDeposit, simulateMyTransfer } from "../actions/wallet.actions";
import type { DepositInfo, WalletFlowProps, WalletStep } from "../models/wallet.model";

const TTL_SEC = DEPOSIT_TTL_MS / 1000;
const QUICK_AMOUNTS = [100, 300, 500, 1000];
const POLL_INTERVAL_MS = 3000;
const SUCCESS_AUTO_CLOSE_SECONDS = 8;

export function WalletFlow({
  shopSlug,
  user,
  receivers,
  initialDeposit,
  history,
  showSimulate,
  withdrawEnabled,
  slipEnabled,
  modeSwitch,
}: WalletFlowProps) {
  const router = useRouter();
  const [step, setStep] = useState<WalletStep>(initialDeposit ? "pay" : "amount");
  const [deposit, setDeposit] = useState<DepositInfo | null>(initialDeposit);

  const [liveBalance, setLiveBalance] = useState<number | null>(null);
  const balance = liveBalance ?? user.balanceSatang;
  const [amount, setAmount] = useState("100");
  const [receiverId, setReceiverId] = useState<number | undefined>(receivers[0]?.id);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [now, setNow] = useState(0);
  const [copied, setCopied] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [paidAt, setPaidAt] = useState(0);
  const [memo, setMemo] = useState("");
  const [slip, setSlip] = useState<SlipData | null>(null);

  useEffect(() => {
    if (step !== "pay" || !deposit) return;
    let stopped = false;
    const timer = setInterval(async () => {
      const r = await pollMyDeposit(deposit.id);
      if (stopped || !r.ok) return;
      setLiveBalance(r.balanceSatang);
      if (r.status === "paid") {
        setSlip(r.slip);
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
      const r = await createMyDeposit(Number(amount), receiverId, memo);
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
    if (!(await copyText((deposit.payAmountSatang / 100).toFixed(2)))) return;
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
    setMemo("");
    setSlip(null);
    setStep("amount");
  }

  return (
    <WalletShell
      shopSlug={shopSlug}
      withdrawEnabled={withdrawEnabled}
      user={user}
      balanceSatang={balance}
      history={history}
      historyOnMobile={step === "amount"}
    >
      <div
        className={`rounded-3xl bg-white shadow-soft ring-1 ring-black/[0.06] ${step === "done" ? "overflow-hidden" : "p-6"}`}
      >
        {notice && <p className={`${noticeCls} mb-4`}>{notice}</p>}
        {error && <p className={`${errorCls} mb-4`}>{error}</p>}

        {step === "amount" && (
          <form onSubmit={onSubmitAmount} className="space-y-5">
            <h1 className="text-lg font-semibold tracking-tight">ฝากเงิน</h1>
            {modeSwitch}
            {receivers.length === 0 && <p className={warnCls}>ระบบยังไม่พร้อมรับฝากเงิน กรุณาติดต่อผู้ดูแล</p>}
            {receivers.length > 1 && (
              <div>
                <label htmlFor="receiver" className={labelCls}>
                  โอนเข้าบัญชี
                </label>
                <select
                  id="receiver"
                  value={receiverId}
                  onChange={(e) => setReceiverId(Number(e.target.value))}
                  className={inputCls}
                >
                  {receivers.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label} · {bankName(r.bank)}
                    </option>
                  ))}
                </select>
              </div>
            )}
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
            {slipEnabled && (
              <div>
                <label htmlFor="memo" className={labelCls}>
                  บันทึกช่วยจำบนสลิป <span className="font-normal text-black/35">(ไม่บังคับ)</span>
                </label>
                <input
                  id="memo"
                  value={memo}
                  maxLength={60}
                  onChange={(e) => setMemo(e.target.value)}
                  placeholder="เช่น ค่าสินค้า"
                  className={inputCls}
                />
              </div>
            )}
            <button type="submit" disabled={pending || receivers.length === 0} className={btnPrimary}>
              {pending ? "กำลังสร้างรายการ…" : "ไปหน้าโอนเงิน"}
            </button>
          </form>
        )}

        {step === "pay" && deposit && (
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
                <Row label="ธนาคาร" value={bankName(deposit.receiver.bank)} />
                <Row label="เลขที่บัญชี" value={deposit.receiver.accountNo} mono />
                <Row label="ชื่อบัญชี" value={deposit.receiver.accountName} />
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
                      className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-rose-500 px-4 text-sm font-medium text-[#fff] transition hover:bg-rose-500/85 disabled:opacity-50"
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
            slip={slip}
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
    </WalletShell>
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
