"use client";
import { ThemeToggle } from "@/shared/ui/theme-toggle";

import { copyText } from "@/shared/utils/clipboard";
import { useEffect, useRef, useState } from "react";
import { bankName } from "@/features/banks";
import { BrandMark } from "@/shared/ui/brand";
import { formatBaht } from "@/shared/utils/money";
import type { CheckoutData } from "../services/checkout.service";

const POLL_MS = 3000;
const REDIRECT_SECONDS = 6;

type Status = CheckoutData["status"];

function Copy({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        if (!(await copyText(value))) return;
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
      className="inline-flex h-8 items-center rounded-full bg-black/[0.07] px-3.5 text-xs font-medium text-black/70 transition hover:bg-black/[0.12] hover:text-ink"
    >
      {done ? "คัดลอกแล้ว ✓" : label}
    </button>
  );
}

export function CheckoutView({ data }: { data: CheckoutData }) {
  const [status, setStatus] = useState<Status>(data.status);
  const [now, setNow] = useState(0);
  const redirected = useRef(false);

  useEffect(() => {
    if (status !== "pending") return;
    let stopped = false;
    const timer = setInterval(async () => {
      const response = await fetch(`/api/checkout/${data.token}`, { cache: "no-store" }).catch(() => null);
      if (!response?.ok || stopped) return;
      const body = (await response.json()) as { status: Status };
      setStatus(body.status);
    }, POLL_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [status, data.token]);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (status !== "paid" || !data.returnUrl || redirected.current) return;
    const timer = setTimeout(() => {
      redirected.current = true;
      window.location.href = data.returnUrl as string;
    }, REDIRECT_SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [status, data.returnUrl]);

  const remaining = status === "pending" && now ? Math.max(0, Math.floor((data.expiresAt - now) / 1000)) : null;
  const mm = remaining === null ? "--" : String(Math.floor(remaining / 60)).padStart(2, "0");
  const ss = remaining === null ? "--" : String(remaining % 60).padStart(2, "0");
  const effective: Status = status === "pending" && remaining === 0 ? "expired" : status;

  return (
    <main className="relative flex min-h-screen flex-1 items-start justify-center overflow-hidden px-4 py-10 sm:py-16">
      <div className="absolute top-4 right-4 z-10">
        <ThemeToggle />
      </div>
      <div aria-hidden className="backdrop-grid pointer-events-none absolute inset-0" />
      <div className="rise relative w-full max-w-md space-y-4">
        <div className="flex items-center justify-center gap-2.5">
          <BrandMark size={30} />
          <span className="text-[15px] font-semibold">{data.merchantName}</span>
        </div>

        <div className="overflow-hidden rounded-3xl bg-white shadow-lift ring-1 ring-black/[0.06]">
          {effective === "paid" ? (
            <div className="px-6 py-10 text-center" role="status">
              <div className="success-pop mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-emerald-50 ring-1 ring-emerald-200">
                <svg viewBox="0 0 56 56" className="h-12 w-12 fill-none" aria-hidden>
                  <path
                    className="success-check stroke-emerald-400"
                    d="M17.5 29l7 7 14-15"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
              <h1 className="mt-5 text-lg font-semibold">ชำระเงินสำเร็จ</h1>
              <div className="num mt-3 text-[40px] leading-none font-semibold">฿{formatBaht(data.amountSatang)}</div>
              <p className="mt-3 text-sm text-black/45">ขอบคุณที่ชำระเงินกับ {data.merchantName}</p>
              {data.returnUrl && (
                <a
                  href={data.returnUrl}
                  className="mt-6 inline-flex h-11 items-center rounded-xl bg-ink px-6 text-sm font-medium text-white"
                >
                  กลับไปยังร้านค้า
                </a>
              )}
            </div>
          ) : effective === "pending" ? (
            <div className="space-y-5 p-6">
              <div className="text-center">
                <div className="text-xs text-black/50">
                  ยอดที่ต้องโอน{data.matchBy === "amount" ? " (ต้องตรงทุกสตางค์)" : ""}
                </div>
                <div className="num mt-2 text-[44px] leading-none font-semibold">฿{formatBaht(data.amountSatang)}</div>
                <div className="mt-3">
                  <Copy value={(data.amountSatang / 100).toFixed(2)} label="คัดลอกยอด" />
                </div>
              </div>

              {data.receiver && (
                <div className="rounded-2xl bg-black/[0.03] p-5 ring-1 ring-black/[0.05]">
                  <dl className="space-y-2.5 text-sm">
                    <div className="flex justify-between gap-4">
                      <dt className="text-black/45">ธนาคาร</dt>
                      <dd className="font-medium">{bankName(data.receiver.bank)}</dd>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <dt className="text-black/45">เลขที่บัญชี</dt>
                      <dd className="flex items-center gap-2 font-mono font-medium">
                        {data.receiver.accountNo}
                        <Copy value={data.receiver.accountNo} label="คัดลอก" />
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-black/45">ชื่อบัญชี</dt>
                      <dd className="text-right font-medium">{data.receiver.accountName}</dd>
                    </div>
                  </dl>
                </div>
              )}

              {data.matchBy === "sender" && data.payer && (
                <p className="rounded-xl bg-sky-50 px-3.5 py-2.5 text-center text-xs leading-relaxed text-sky-800 ring-1 ring-sky-100 ring-inset">
                  กรุณาโอนจากบัญชีที่ลงทะเบียน: {bankName(data.payer.bank)} •••• {data.payer.accountTail} ({data.payer.name})
                  <br />
                  หากโอนจากบัญชีอื่น ระบบจะไม่เห็นรายการ
                </p>
              )}

              <div className="flex items-center justify-between text-sm text-black/50">
                <span className="inline-flex items-center gap-2">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-amber-500" />
                  รอรับเงิน…
                </span>
                <span className="num font-mono text-ink">
                  {mm}:{ss}
                </span>
              </div>
            </div>
          ) : (
            <div className="px-6 py-10 text-center">
              <h1 className="text-lg font-semibold">{effective === "expired" ? "รายการหมดอายุ" : "รายการถูกยกเลิก"}</h1>
              <p className="mt-2 text-sm text-black/50">
                {effective === "expired"
                  ? "ไม่พบเงินเข้าภายในเวลาที่กำหนด หากโอนไปแล้วกรุณาติดต่อร้านค้า"
                  : "รายการนี้ถูกยกเลิกแล้ว กรุณาสร้างรายการใหม่จากร้านค้า"}
              </p>
              {data.returnUrl && (
                <a
                  href={data.returnUrl}
                  className="mt-6 inline-flex h-11 items-center rounded-xl bg-ink px-6 text-sm font-medium text-white"
                >
                  กลับไปยังร้านค้า
                </a>
              )}
            </div>
          )}
        </div>
        <p className="text-center text-xs text-black/30">ชำระผ่านการโอนเงินธนาคาร · ตรวจสอบอัตโนมัติ</p>
      </div>
    </main>
  );
}
