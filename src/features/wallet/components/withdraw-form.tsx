"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { bankName } from "@/features/banks";
import { btnPrimary, errorCls, inputCls, labelCls, noticeCls } from "@/shared/ui/styles";
import { computeFee } from "@/shared/utils/fee";
import { formatBaht, formatDateTime } from "@/shared/utils/money";
import { cancelMyWithdrawal, confirmIncomingTransfer, requestMyWithdrawal } from "../actions/wallet.actions";
import { confirmDialog } from "@/shared/ui/dialog";

export interface WithdrawRow {
  id: number;
  amountSatang: number;
  netSatang: number;
  status: "pending" | "approved" | "paid" | "rejected" | "cancelled";
  requestedAt: number;
  rejectReason: string | null;
  /** Set while other customers are paying this withdrawal directly. */
  receivedSatang: number | null;
}

export interface IncomingRow {
  id: number;
  payer: string;
  amountSatang: number;
  createdAt: number;
}

const STATUS: Record<WithdrawRow["status"], { label: string; cls: string }> = {
  pending: { label: "รอตรวจสอบ", cls: "bg-amber-50 text-amber-700 ring-amber-600/15" },
  approved: { label: "อนุมัติแล้ว รอโอน", cls: "bg-amber-50 text-amber-700 ring-amber-600/15" },
  paid: { label: "โอนแล้ว", cls: "bg-emerald-50 text-emerald-700 ring-emerald-600/15" },
  rejected: { label: "ปฏิเสธ", cls: "bg-rose-50 text-rose-700 ring-rose-600/15" },
  cancelled: { label: "ยกเลิก", cls: "bg-black/[0.04] text-black/50 ring-black/10" },
};

interface Props {
  slug: string;
  balanceSatang: number;
  blocked: boolean;
  destination: { bank: string; accountTail: string; name: string };
  limits: { minSatang: number; maxSatang: number };
  feeRule: { bps: number; fixedSatang: number };
  rows: WithdrawRow[];
  incoming: IncomingRow[];
}

export function WithdrawForm({ slug, balanceSatang, blocked, destination, limits, feeRule, rows, incoming }: Props) {
  const router = useRouter();
  const [amount, setAmount] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // While money is on its way to this customer, keep the page fresh so new transfers show up.
  const watching = incoming.length > 0 || rows.some((row) => row.receivedSatang !== null);
  useEffect(() => {
    if (!watching) return;
    const timer = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(timer);
  }, [watching, router]);

  const baht = Number(amount);
  const valid = Number.isInteger(baht) && baht > 0;
  const fee = valid ? computeFee(baht * 100, feeRule.bps, feeRule.fixedSatang) : 0;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const result = await requestMyWithdrawal(baht);
      if (!result.ok) return setError(result.error);
      setAmount("");
      setNotice("ส่งคำขอถอนแล้ว ร้านจะตรวจสอบและโอนเข้าบัญชีของคุณ");
      router.refresh();
    });
  }

  async function confirmReceived(row: IncomingRow) {
    const sure = await confirmDialog({
      title: `ได้รับเงิน ฿${formatBaht(row.amountSatang)} จาก ${row.payer} แล้วใช่ไหม?`,
      message: "ตรวจสอบในแอปธนาคารของคุณก่อนกดยืนยัน เมื่อยืนยันแล้วเครดิตของผู้โอนจะเพิ่มทันที ย้อนกลับไม่ได้",
      confirmLabel: "ได้รับแล้ว",
      cancelLabel: "ยังไม่ได้รับ",
    });
    if (!sure) return;
    setError(null);
    startTransition(async () => {
      const result = await confirmIncomingTransfer(row.id);
      if (!result.ok) return setError(result.error);
      router.refresh();
    });
  }

  async function cancel(id: number) {
    const sure = await confirmDialog({
      title: "ยกเลิกคำขอถอนนี้?",
      message: "เครดิตที่กันไว้จะถูกคืนให้คุณทันที",
      confirmLabel: "ยกเลิกคำขอ",
      cancelLabel: "ไม่ยกเลิก",
      tone: "danger",
    });
    if (!sure) return;
    setError(null);
    startTransition(async () => {
      const result = await cancelMyWithdrawal(id);
      if (!result.ok) return setError(result.error);
      router.refresh();
    });
  }

  return (
    <div className="rise w-full max-w-md space-y-4">
      <Link href={`/s/${slug}/wallet`} className="inline-flex items-center gap-1 text-sm text-black/50 hover:text-ink">
        ← กลับ
      </Link>

      <div className="rounded-3xl bg-white p-6 shadow-soft ring-1 ring-black/[0.06]">
        <h1 className="text-lg font-semibold tracking-tight">ถอนเครดิต</h1>
        <p className="mt-1 text-sm text-black/50">
          เครดิตคงเหลือ <span className="num font-medium text-ink">฿{formatBaht(balanceSatang)}</span>
        </p>

        <form onSubmit={submit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="amount" className={labelCls}>
              จำนวนเงินที่ต้องการถอน (บาท)
            </label>
            <input
              id="amount"
              type="number"
              inputMode="numeric"
              min={Math.ceil(limits.minSatang / 100)}
              max={Math.floor(limits.maxSatang / 100)}
              step={1}
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={`ขั้นต่ำ ${formatBaht(limits.minSatang)}`}
              className={`${inputCls} num h-14 text-2xl font-semibold`}
            />
            <p className="mt-2 text-xs text-black/40">
              ขั้นต่ำ ฿{formatBaht(limits.minSatang)} · สูงสุด ฿{formatBaht(limits.maxSatang)}
            </p>
          </div>

          {valid && (
            <dl className="space-y-2 rounded-2xl bg-black/[0.03] p-4 text-sm ring-1 ring-black/[0.05]">
              <div className="flex justify-between">
                <dt className="text-black/45">ค่าธรรมเนียม</dt>
                <dd className="num font-medium">฿{formatBaht(fee)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-black/45">ยอดที่จะได้รับ</dt>
                <dd className="num font-semibold">฿{formatBaht(baht * 100 - fee)}</dd>
              </div>
              <div className="flex justify-between border-t border-dashed border-black/15 pt-2">
                <dt className="text-black/45">โอนเข้าบัญชี</dt>
                <dd className="text-right font-medium">
                  {bankName(destination.bank)} •••• {destination.accountTail}
                  <span className="block text-xs font-normal text-black/40">{destination.name}</span>
                </dd>
              </div>
            </dl>
          )}

          {error && <p className={errorCls}>{error}</p>}
          {notice && <p className={noticeCls}>{notice}</p>}
          <button type="submit" disabled={pending || blocked || !valid} className={btnPrimary}>
            {pending ? "กำลังส่งคำขอ…" : "ส่งคำขอถอน"}
          </button>
          {blocked && <p className="text-center text-xs text-rose-400">บัญชีนี้ถูกระงับการทำรายการ</p>}
        </form>
      </div>

      {incoming.length > 0 && (
        <div className="overflow-hidden rounded-3xl bg-white shadow-soft ring-1 ring-black/[0.06]">
          <h2 className="border-b border-black/[0.06] px-6 py-4 text-sm font-semibold">มีผู้โอนเงินเข้าบัญชีของคุณ</h2>
          <p className="px-6 pt-3 text-xs leading-relaxed text-black/45">
            ลูกค้าท่านอื่นโอนเงินให้คุณแทนการที่ร้านโอนเอง ตรวจสอบยอดในแอปธนาคารแล้วกดยืนยันทีละรายการ
          </p>
          <ul className="divide-y divide-black/[0.05]">
            {incoming.map((row) => (
              <li key={row.id} className="flex items-center justify-between gap-3 px-6 py-3.5 text-sm">
                <div>
                  <div className="num font-medium">฿{formatBaht(row.amountSatang)}</div>
                  <div className="mt-0.5 text-xs text-black/40">
                    จาก {row.payer} · {formatDateTime(row.createdAt)}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => confirmReceived(row)}
                  className="inline-flex h-9 items-center rounded-xl bg-ink px-4 text-xs font-medium text-white transition hover:opacity-85 disabled:opacity-50"
                >
                  ได้รับเงินแล้ว
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {rows.length > 0 && (
        <div className="overflow-hidden rounded-3xl bg-white shadow-soft ring-1 ring-black/[0.06]">
          <h2 className="border-b border-black/[0.06] px-6 py-4 text-sm font-semibold">คำขอถอนล่าสุด</h2>
          <ul className="divide-y divide-black/[0.05]">
            {rows.map((row) => (
              <li key={row.id} className="flex items-center justify-between gap-3 px-6 py-3.5 text-sm">
                <div>
                  <div className="num font-medium">฿{formatBaht(row.amountSatang)}</div>
                  <div className="mt-0.5 text-xs text-black/40">
                    {formatDateTime(row.requestedAt)}
                    {row.rejectReason ? ` · ${row.rejectReason}` : ""}
                    {row.receivedSatang !== null
                      ? ` · รับจากผู้ฝากแล้ว ฿${formatBaht(row.receivedSatang)} / ฿${formatBaht(row.netSatang)}`
                      : ""}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {row.status === "pending" && (
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => cancel(row.id)}
                      className="text-xs text-black/45 underline underline-offset-4 hover:text-rose-400"
                    >
                      ยกเลิก
                    </button>
                  )}
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${STATUS[row.status].cls}`}
                  >
                    {STATUS[row.status].label}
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
