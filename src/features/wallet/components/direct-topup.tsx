"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { bankName } from "@/features/banks";
import { warnCls } from "@/shared/ui/styles";
import { pollMyTopup } from "../actions/wallet.actions";
import type { WalletFlowProps } from "../models/wallet.model";
import { PaymentSuccess } from "./payment-success";
import { WalletShell } from "./wallet-shell";

const POLL_INTERVAL_MS = 3000;
const SUCCESS_AUTO_CLOSE_SECONDS = 8;

interface Received {
  id: number;
  amountSatang: number;
  paidAt: number;
}

export function DirectTopup({ user, receiver, history, lastPaidDepositId }: WalletFlowProps) {
  const router = useRouter();
  const knownId = useRef(lastPaidDepositId ?? 0);
  const [balance, setBalance] = useState<number | null>(null);
  const [received, setReceived] = useState<Received | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let stopped = false;
    const timer = setInterval(async () => {
      const result = await pollMyTopup();
      if (stopped || !result.ok) return;
      setBalance(result.balanceSatang);
      if (result.latest && result.latest.id > knownId.current) {
        knownId.current = result.latest.id;
        setReceived(result.latest);
      }
    }, POLL_INTERVAL_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, []);

  async function copyAccount() {
    if (!receiver) return;
    await navigator.clipboard.writeText(receiver.accountNo);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  function dismiss() {
    setReceived(null);
    router.refresh();
  }

  const displayBalance = balance ?? user.balanceSatang;

  return (
    <WalletShell user={user} balanceSatang={displayBalance} history={history} historyOnMobile={!received}>
      <div
        className={`rounded-3xl bg-white shadow-soft ring-1 ring-black/[0.06] ${received ? "overflow-hidden" : "p-6"}`}
      >
        {received ? (
          <PaymentSuccess
            amountSatang={received.amountSatang}
            balanceSatang={displayBalance}
            depositId={received.id}
            paidAt={received.paidAt}
            autoCloseSeconds={SUCCESS_AUTO_CLOSE_SECONDS}
            onDone={dismiss}
          />
        ) : (
          <div className="space-y-5">
            <h1 className="text-lg font-semibold tracking-tight">ฝากเงิน</h1>
            {!receiver ? (
              <p className={warnCls}>ระบบยังไม่พร้อมรับฝากเงิน กรุณาติดต่อผู้ดูแล</p>
            ) : (
              <>
                <div className="rounded-2xl bg-black/[0.03] p-5 ring-1 ring-black/[0.05]">
                  <div className="text-center text-xs text-black/50">โอนเข้าบัญชีนี้</div>
                  <div className="num mt-2 text-center font-mono text-[28px] leading-none font-semibold tracking-wide text-ink">
                    {receiver.accountNo}
                  </div>
                  <div className="mt-3 flex justify-center">
                    <button
                      type="button"
                      onClick={copyAccount}
                      className="inline-flex h-8 items-center rounded-full bg-white px-3.5 text-xs font-medium text-black/60 shadow-soft ring-1 ring-black/[0.06] transition hover:text-ink"
                    >
                      {copied ? "คัดลอกแล้ว ✓" : "คัดลอกเลขบัญชี"}
                    </button>
                  </div>
                  <div aria-hidden className="mt-5 border-t border-dashed border-black/15" />
                  <dl className="mt-4 space-y-2.5 text-sm">
                    <div className="flex justify-between gap-4">
                      <dt className="text-black/45">ธนาคาร</dt>
                      <dd className="text-right font-medium text-ink">{bankName(receiver.bank)}</dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-black/45">ชื่อบัญชี</dt>
                      <dd className="text-right font-medium text-ink">{receiver.accountName}</dd>
                    </div>
                  </dl>
                </div>

                <p className="rounded-xl bg-sky-50 px-3.5 py-2.5 text-center text-xs leading-relaxed text-sky-800 ring-1 ring-inset ring-sky-100">
                  โอนจำนวนเท่าไรก็ได้ จากบัญชีของคุณเท่านั้น: {bankName(user.bank)} •••• {user.accountTail} ({user.name})
                  <br />
                  ระบบเพิ่มเครดิตให้อัตโนมัติเมื่อได้รับเงิน
                </p>

                <div className="flex items-center gap-2 text-sm text-black/50">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-amber-500" />
                  พร้อมรับเงิน…
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </WalletShell>
  );
}
