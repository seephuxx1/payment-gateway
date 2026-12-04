"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { bankName } from "@/lib/banks";
import { formatBaht, formatDateTime } from "@/lib/money";
import { btnPrimary, errorCls, labelCls, noticeCls, warnCls } from "@/lib/styles";
import { createMyDeposit, logoutCustomer, pollMyDeposit, simulateMyTransfer, type DepositInfo } from "./actions";

type Receiver = { bank: string; accountNo: string; accountName: string } | null;
type HistoryItem = {
  id: number;
  amountSatang: number;
  status: "pending" | "paid" | "expired";
  createdAt: number;
};
type Step = "amount" | "pay" | "done" | "expired";

const TTL_SEC = 15 * 60; // อายุรายการฝาก (ต้องตรงกับ DEPOSIT_TTL_MS ในฝั่งเซิร์ฟเวอร์)
const QUICK = [100, 300, 500, 1000];

export function WalletFlow({
  user,
  receiver,
  initialDeposit,
  history,
  showSimulate,
}: {
  user: { name: string; username: string | null; bank: string; accountTail: string; balanceSatang: number };
  receiver: Receiver;
  initialDeposit: DepositInfo | null;
  history: HistoryItem[];
  showSimulate: boolean;
}) {
  const router = useRouter();
  const [step, setStep] = useState<Step>(initialDeposit ? "pay" : "amount");
  const [deposit, setDeposit] = useState<DepositInfo | null>(initialDeposit);
  // เครดิตที่ poll ได้ล่าสุดระหว่างรอโอน; ถ้ายังไม่มีให้ใช้ค่าจากเซิร์ฟเวอร์ (props) เสมอ
  // — ห้ามก๊อป props ลง state เพราะเมื่อข้อมูลจากเซิร์ฟเวอร์อัปเดตจะไม่ตามมา
  const [liveBalance, setLiveBalance] = useState<number | null>(null);
  const balance = liveBalance ?? user.balanceSatang;
  const [amount, setAmount] = useState("100");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [now, setNow] = useState(0);
  const [copied, setCopied] = useState(false);

  // poll สถานะทุก 3 วินาทีระหว่างรอโอน
  useEffect(() => {
    if (step !== "pay" || !deposit) return;
    let stopped = false;
    const timer = setInterval(async () => {
      const r = await pollMyDeposit(deposit.id);
      if (stopped || !r.ok) return;
      setLiveBalance(r.balanceSatang);
      if (r.status === "paid") setStep("done");
      else if (r.status === "expired") setStep("expired");
    }, 3000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [step, deposit]);

  // นับถอยหลัง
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

  function again() {
    router.refresh(); // โหลดประวัติการฝากล่าสุดจากเซิร์ฟเวอร์ใหม่
    setError(null);
    setNotice(null);
    setDeposit(null);
    setStep("amount");
  }

  return (
    <div className="rise w-full max-w-md space-y-4">
      {/* บัตรสรุปบัญชี */}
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
          <form action={logoutCustomer}>
            <button
              type="submit"
              className="rounded-full bg-white/[0.08] px-3 py-1.5 text-xs text-white/70 transition hover:bg-white/[0.15] hover:text-white"
            >
              ออกจากระบบ
            </button>
          </form>
        </div>
        <div className="relative mt-8 text-xs tracking-wide text-white/45">เครดิตคงเหลือ</div>
        <div className="num relative mt-1 text-[40px] leading-none font-semibold">฿{formatBaht(balance)}</div>
      </div>

      <div className="rounded-3xl bg-white p-6 shadow-soft ring-1 ring-black/[0.06]">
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
                {QUICK.map((q) => (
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

            {/* ใบสรุปยอด */}
            <div className="relative rounded-2xl bg-black/[0.03] p-5 text-center ring-1 ring-black/[0.05]">
              <div className="text-xs text-black/50">ยอดที่ต้องโอน (ต้องตรงทุกสตางค์)</div>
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
              {/* รอยปรุแบบใบเสร็จ */}
              <div aria-hidden className="mt-5 border-t border-dashed border-black/15" />
              <dl className="mt-4 space-y-2.5 text-left text-sm">
                <Row label="ธนาคาร" value={bankName(receiver.bank)} />
                <Row label="เลขที่บัญชี" value={receiver.accountNo} mono />
                <Row label="ชื่อบัญชี" value={receiver.accountName} />
              </dl>
            </div>

            <p className="text-center text-xs text-black/45">โอนให้ตรงยอดด้านบนเท่านั้น ระบบจะเพิ่มเครดิตให้อัตโนมัติเมื่อได้รับเงิน</p>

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
          <div className="space-y-4 py-2 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 ring-8 ring-emerald-50/50">
              <svg viewBox="0 0 24 24" className="h-8 w-8 fill-none stroke-emerald-600 stroke-[2.2]" aria-hidden>
                <path d="M5 12.5l4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <h1 className="text-lg font-semibold tracking-tight">ได้รับเงินแล้ว</h1>
            <p className="text-sm text-black/50">
              เพิ่มเครดิต <span className="num font-medium text-ink">฿{formatBaht(deposit.payAmountSatang)}</span> เรียบร้อย
            </p>
            <button type="button" onClick={again} className={btnPrimary}>
              ฝากเพิ่ม
            </button>
          </div>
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

      {history.length > 0 && step === "amount" && (
        <div className="rounded-3xl bg-white shadow-soft ring-1 ring-black/[0.06]">
          <h2 className="border-b border-black/[0.06] px-6 py-4 text-sm font-semibold">รายการฝากล่าสุด</h2>
          <ul className="divide-y divide-black/[0.05]">
            {history.map((h) => (
              <li key={h.id} className="flex items-center justify-between px-6 py-3.5 text-sm">
                <div>
                  <div className="num font-medium">฿{formatBaht(h.amountSatang)}</div>
                  <div className="mt-0.5 text-xs text-black/40">{formatDateTime(h.createdAt)}</div>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
                    h.status === "paid"
                      ? "bg-emerald-50 text-emerald-700 ring-emerald-600/15"
                      : h.status === "pending"
                        ? "bg-amber-50 text-amber-700 ring-amber-600/15"
                        : "bg-black/[0.04] text-black/50 ring-black/10"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      h.status === "paid" ? "bg-emerald-500" : h.status === "pending" ? "bg-amber-500" : "bg-black/30"
                    }`}
                  />
                  {h.status === "paid" ? "สำเร็จ" : h.status === "pending" ? "รอโอน" : "หมดอายุ"}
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
