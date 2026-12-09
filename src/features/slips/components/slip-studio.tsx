"use client";

import { useMemo, useState } from "react";
import { btnGhost, inputCls, labelCls } from "@/shared/ui/styles";
import { SLIP_ACCENTS, type SlipAccent, type SlipData } from "../models/slip.model";
import { PaymentSlip } from "./payment-slip";

export interface BankOption {
  code: string;
  name: string;
}

interface Recent {
  id: number;
  label: string;
  slip: SlipData;
}

function toLocalInput(ms: number): string {
  const date = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Deterministic pseudo code so the sample looks complete; it is labelled as a sample on the slip itself. */
function sampleCode(...parts: (string | number)[]): string {
  let hash = 2166136261;
  for (const char of parts.join("|")) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  const hex = hash.toString(16).toUpperCase().padStart(8, "0");
  return `DEMO-${hex.slice(0, 4)}-${hex.slice(4, 8)}`;
}

export function SlipStudio({
  shopName,
  banks,
  recents,
  initialNow,
  defaultTo,
}: {
  shopName: string;
  banks: BankOption[];
  recents: Recent[];
  initialNow: number;
  defaultTo: { name: string; bank: string; accountNo: string };
}) {
  const [fromName, setFromName] = useState("สมชาย ใจดี");
  const [fromBank, setFromBank] = useState("KBANK");
  const [fromAccount, setFromAccount] = useState("1234567890");
  const [toName, setToName] = useState(defaultTo.name);
  const [toBank, setToBank] = useState(defaultTo.bank);
  const [toAccount, setToAccount] = useState(defaultTo.accountNo);
  const [amount, setAmount] = useState("1500.00");
  const [fee, setFee] = useState("0");
  const [when, setWhen] = useState(toLocalInput(initialNow));
  const [reference, setReference] = useState("SMP-0001");
  const [memo, setMemo] = useState("ค่าสินค้า");
  const [accent, setAccent] = useState<SlipAccent>("green");

  const amountValue = Number(amount.replace(/,/g, ""));
  const feeValue = Number(fee.replace(/,/g, ""));
  const amountInvalid = !Number.isFinite(amountValue) || amountValue < 0 || amount.trim() === "";
  const feeInvalid = !Number.isFinite(feeValue) || feeValue < 0;
  const amountSatang = amountInvalid ? 0 : Math.round(amountValue * 100);
  const feeSatang = feeInvalid ? 0 : Math.round(feeValue * 100);
  const paidAt = Number.isNaN(Date.parse(when)) ? initialNow : Date.parse(when);

  const data: SlipData = useMemo(
    () => ({
      shopName,
      amountSatang,
      feeSatang,
      paidAt,
      reference,
      memo,
      from: { name: fromName, bank: fromBank, accountNo: fromAccount },
      to: { name: toName, bank: toBank, accountNo: toAccount },
      verifyCode: sampleCode(amountSatang, paidAt, reference, fromAccount, toAccount),
    }),
    [
      shopName,
      amountSatang,
      feeSatang,
      paidAt,
      reference,
      memo,
      fromName,
      fromBank,
      fromAccount,
      toName,
      toBank,
      toAccount,
    ],
  );

  function load(id: string) {
    const picked = recents.find((item) => String(item.id) === id);
    if (!picked) return;
    const { slip } = picked;
    setFromName(slip.from.name);
    setFromBank(slip.from.bank);
    setFromAccount(slip.from.accountNo);
    setToName(slip.to.name);
    setToBank(slip.to.bank);
    setToAccount(slip.to.accountNo);
    setAmount((slip.amountSatang / 100).toFixed(2));
    setWhen(toLocalInput(slip.paidAt));
    setReference(slip.reference);
    setMemo(slip.memo);
  }

  const select = `${inputCls} h-10 text-sm`;
  const input = `${inputCls} h-10 text-sm`;

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_420px]">
      <div className="space-y-6 print:hidden">
        {recents.length > 0 && (
          <div>
            <label htmlFor="recent" className={labelCls}>
              ดึงข้อมูลจากรายการที่ฝากแล้ว
            </label>
            <select id="recent" className={select} defaultValue="" onChange={(event) => load(event.target.value)}>
              <option value="">เลือกรายการ…</option>
              {recents.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
        )}

        <fieldset className="space-y-3">
          <legend className="mb-1 text-sm font-semibold">ผู้โอน</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="fromName" className={labelCls}>
                ชื่อ
              </label>
              <input
                id="fromName"
                className={input}
                value={fromName}
                onChange={(e) => setFromName(e.target.value)}
                maxLength={60}
              />
            </div>
            <div>
              <label htmlFor="fromBank" className={labelCls}>
                ธนาคาร
              </label>
              <select id="fromBank" className={select} value={fromBank} onChange={(e) => setFromBank(e.target.value)}>
                {banks.map((bank) => (
                  <option key={bank.code} value={bank.code}>
                    {bank.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="fromAccount" className={labelCls}>
                เลขบัญชี (แสดงเฉพาะ 4 หลักท้าย)
              </label>
              <input
                id="fromAccount"
                className={input}
                inputMode="numeric"
                value={fromAccount}
                onChange={(e) => setFromAccount(e.target.value)}
                maxLength={20}
              />
            </div>
          </div>
        </fieldset>

        <fieldset className="space-y-3">
          <legend className="mb-1 text-sm font-semibold">ผู้รับ</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="toName" className={labelCls}>
                ชื่อบัญชี
              </label>
              <input
                id="toName"
                className={input}
                value={toName}
                onChange={(e) => setToName(e.target.value)}
                maxLength={60}
              />
            </div>
            <div>
              <label htmlFor="toBank" className={labelCls}>
                ธนาคาร
              </label>
              <select id="toBank" className={select} value={toBank} onChange={(e) => setToBank(e.target.value)}>
                {banks.map((bank) => (
                  <option key={bank.code} value={bank.code}>
                    {bank.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="toAccount" className={labelCls}>
                เลขบัญชี
              </label>
              <input
                id="toAccount"
                className={input}
                inputMode="numeric"
                value={toAccount}
                onChange={(e) => setToAccount(e.target.value)}
                maxLength={20}
              />
            </div>
          </div>
        </fieldset>

        <fieldset className="space-y-3">
          <legend className="mb-1 text-sm font-semibold">รายการ</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="amount" className={labelCls}>
                จำนวนเงิน (บาท)
              </label>
              <input
                id="amount"
                className={input}
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                maxLength={14}
                aria-invalid={amountInvalid}
              />
              {amountInvalid && <p className="mt-1 text-xs text-rose-400">กรอกเป็นตัวเลข เช่น 1500.00</p>}
            </div>
            <div>
              <label htmlFor="fee" className={labelCls}>
                ค่าธรรมเนียม (บาท)
              </label>
              <input
                id="fee"
                className={input}
                inputMode="decimal"
                value={fee}
                onChange={(e) => setFee(e.target.value)}
                maxLength={10}
                aria-invalid={feeInvalid}
              />
              {feeInvalid && <p className="mt-1 text-xs text-rose-400">กรอกเป็นตัวเลข เช่น 0</p>}
            </div>
            <div>
              <label htmlFor="when" className={labelCls}>
                วันและเวลา
              </label>
              <input
                id="when"
                type="datetime-local"
                className={input}
                value={when}
                onChange={(e) => setWhen(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="reference" className={labelCls}>
                เลขที่รายการ
              </label>
              <input
                id="reference"
                className={`${input} font-mono`}
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                maxLength={24}
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="memo" className={labelCls}>
                บันทึกช่วยจำ
              </label>
              <input
                id="memo"
                className={input}
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
                maxLength={60}
              />
            </div>
          </div>
        </fieldset>

        <div>
          <div className={labelCls}>สีของสลิป</div>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="สีของสลิป">
            {SLIP_ACCENTS.map((item) => (
              <button
                key={item.key}
                type="button"
                role="radio"
                aria-checked={accent === item.key}
                onClick={() => setAccent(item.key)}
                className={`flex h-10 items-center gap-2 rounded-xl border px-3 text-sm transition ${
                  accent === item.key
                    ? "border-black/50 text-ink"
                    : "border-black/10 text-black/55 hover:border-black/25"
                }`}
              >
                <span className="h-4 w-4 rounded-full" style={{ background: item.color }} />
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="lg:sticky lg:top-24 lg:self-start">
        <div className="mb-3 flex items-center justify-between gap-3 print:hidden">
          <h2 className="text-sm font-semibold">ตัวอย่างสลิป</h2>
          <button type="button" onClick={() => window.print()} className={`${btnGhost} h-9 px-3 text-xs`}>
            พิมพ์ / บันทึกเป็น PDF
          </button>
        </div>
        <div className="rounded-3xl bg-black/[0.04] p-4 sm:p-6 print:bg-transparent print:p-0">
          <PaymentSlip id="slip-print" data={data} accent={accent} sample />
        </div>
        <p className="mt-3 text-xs leading-relaxed text-black/40 print:hidden">
          สลิปที่สร้างจากข้อมูลที่กรอกเองจะมีลายน้ำ &ldquo;ตัวอย่าง&rdquo; เสมอ ใช้ดูรูปแบบเท่านั้น ส่วนสลิปของรายการที่ชำระจริง
          ดูได้ที่หน้ารายละเอียดธุรกรรม
        </p>
      </div>
    </div>
  );
}
