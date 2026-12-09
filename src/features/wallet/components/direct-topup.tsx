"use client";

import { copyText } from "@/shared/utils/clipboard";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { bankName } from "@/features/banks";
import { warnCls } from "@/shared/ui/styles";
import { pollMyTopup } from "../actions/wallet.actions";
import type { ReceiverInfo, WalletFlowProps } from "../models/wallet.model";
import type { SlipData } from "@/features/slips/models/slip.model";
import { DepositPopup } from "./deposit-popup";
import { WalletShell } from "./wallet-shell";

const POLL_INTERVAL_MS = 3000;
const SUCCESS_AUTO_CLOSE_SECONDS = 8;

interface Received {
  id: number;
  amountSatang: number;
  paidAt: number;
  slip: SlipData | null;
}

export function DirectTopup({
  shopSlug,
  user,
  receivers,
  history,
  lastPaidDepositId,
  withdrawEnabled,
  modeSwitch,
}: WalletFlowProps) {
  const router = useRouter();
  const knownId = useRef(lastPaidDepositId ?? 0);
  const [balance, setBalance] = useState<number | null>(null);
  const [received, setReceived] = useState<Received | null>(null);
  const [copied, setCopied] = useState<number | null>(null);

  useEffect(() => {
    let stopped = false;
    const timer = setInterval(async () => {
      const result = await pollMyTopup();
      if (stopped || !result.ok) return;
      setBalance(result.balanceSatang);
      if (result.latest && result.latest.id > knownId.current) {
        knownId.current = result.latest.id;
        setReceived(result.latest);
        router.refresh();
      }
    }, POLL_INTERVAL_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [router]);

  async function copyAccount(receiver: ReceiverInfo) {
    if (!(await copyText(receiver.accountNo))) return;
    setCopied(receiver.id);
    setTimeout(() => setCopied(null), 1500);
  }

  function dismiss() {
    setReceived(null);
  }

  const displayBalance = balance ?? user.balanceSatang;

  return (
    <WalletShell
      shopSlug={shopSlug}
      withdrawEnabled={withdrawEnabled}
      user={user}
      balanceSatang={displayBalance}
      history={history}
      historyOnMobile
    >
      <div className="rounded-3xl bg-white p-6 shadow-soft ring-1 ring-black/[0.06]">
        <div className="space-y-5">
          {modeSwitch}
          <h1 className="text-lg font-semibold tracking-tight">ฝากเงิน</h1>
          {receivers.length === 0 ? (
            <p className={warnCls}>ระบบยังไม่พร้อมรับฝากเงิน กรุณาติดต่อผู้ดูแล</p>
          ) : (
            <>
              {receivers.map((receiver) => (
                <div key={receiver.id} className="rounded-2xl bg-black/[0.03] p-5 ring-1 ring-black/[0.05]">
                  <div className="text-center text-xs text-black/50">
                    โอนเข้าบัญชีนี้{receivers.length > 1 ? ` · ${receiver.label}` : ""}
                  </div>
                  <div className="num mt-2 text-center font-mono text-[28px] leading-none font-semibold tracking-wide text-ink">
                    {receiver.accountNo}
                  </div>
                  <div className="mt-3 flex justify-center">
                    <button
                      type="button"
                      onClick={() => copyAccount(receiver)}
                      className="inline-flex h-8 items-center rounded-full bg-white px-3.5 text-xs font-medium text-black/60 shadow-soft ring-1 ring-black/[0.06] transition hover:text-ink"
                    >
                      {copied === receiver.id ? "คัดลอกแล้ว ✓" : "คัดลอกเลขบัญชี"}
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
              ))}

              <p className="rounded-xl bg-sky-50 px-3.5 py-2.5 text-center text-xs leading-relaxed text-sky-800 ring-1 ring-inset ring-sky-100">
                กรุณาโอนมาจากบัญชีที่ลงทะเบียนเท่านั้น
                <br />
                หากไม่โอนเงินจากบัญชีที่ใช้สมัคร เงินจะไม่เข้าระบบ
              </p>

              <div className="flex items-center gap-2 text-sm text-black/50">
                <span className="h-2 w-2 animate-pulse rounded-full bg-amber-500" />
                พร้อมรับเงิน…
              </div>
            </>
          )}
        </div>
      </div>
      {received && (
        <DepositPopup
          amountSatang={received.amountSatang}
          balanceSatang={displayBalance}
          depositId={received.id}
          paidAt={received.paidAt}
          slip={received.slip}
          autoCloseSeconds={SUCCESS_AUTO_CLOSE_SECONDS}
          onClose={dismiss}
        />
      )}
    </WalletShell>
  );
}
