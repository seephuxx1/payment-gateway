"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { ROUTES } from "@/config/constants";
import { bankName } from "@/features/banks";
import { confirmDialog } from "@/shared/ui/dialog";
import { btnPrimary, errorCls, inputCls, labelCls } from "@/shared/ui/styles";
import { formatBaht } from "@/shared/utils/money";
import {
  creditFromSlipAction,
  searchSlipCustomersAction,
  type CustomerHit,
  type SlipCreditActionResult,
} from "../actions/slip-credit.actions";

export function SlipCreditForm({ initialCustomer }: { initialCustomer: CustomerHit | null }) {
  const [customer, setCustomer] = useState<CustomerHit | null>(initialCustomer);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<CustomerHit[]>([]);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Extract<SlipCreditActionResult, { ok: true }> | null>(null);
  const [pending, startTransition] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    // The preview lives only as long as the chosen file.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function search(value: string) {
    setQuery(value);
    if (value.trim().length < 2) return setHits([]);
    startTransition(async () => setHits(await searchSlipCustomersAction(value)));
  }

  function chooseFile(next: File | null) {
    setFile(next);
    if (!next) setPreview(null);
  }

  function reset() {
    setCustomer(null);
    setQuery("");
    setHits([]);
    setAmount("");
    setNote("");
    chooseFile(null);
    setError(null);
    setDone(null);
    if (fileInput.current) fileInput.current.value = "";
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (!customer) return setError("กรุณาเลือกลูกค้า");
    if (!file) return setError("กรุณาแนบรูปสลิป");
    const sure = await confirmDialog({
      title: `เติมเครดิต ฿${amount || "0"} ให้ ${customer.name}?`,
      message: "ตรวจยอดและวันเวลาในสลิปแล้วว่าตรงกับที่กรอก เครดิตจะเพิ่มทันทีและย้อนกลับเองไม่ได้ (ต้องปรับยอดหักออก)",
      confirmLabel: "เติมเครดิต",
    });
    if (!sure) return;
    const body = new FormData();
    body.set("userId", String(customer.id));
    body.set("customerName", customer.name);
    body.set("amount", amount);
    body.set("note", note);
    body.set("slip", file);
    startTransition(async () => {
      const result = await creditFromSlipAction(body);
      if (result.ok) setDone(result);
      else setError(result.error);
    });
  }

  if (done) {
    return (
      <div className="max-w-xl space-y-4 rounded-2xl bg-white p-6 shadow-soft ring-1 ring-black/[0.06]">
        <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700 ring-1 ring-emerald-100 ring-inset">
          เติมเครดิต ฿{formatBaht(done.amountSatang)} ให้ {done.customerName} แล้ว เครดิตคงเหลือ ฿
          {formatBaht(done.balanceSatang)}
        </p>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`${ROUTES.adminPayments}/${done.depositId}`}
            className="inline-flex h-10 items-center rounded-xl border border-black/10 px-4 text-sm font-medium text-black/70 hover:text-ink"
          >
            ดูรายการ
          </Link>
          <button type="button" onClick={reset} className={`${btnPrimary} sm:w-auto`}>
            เติมรายการต่อไป
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-5 rounded-2xl bg-white p-6 shadow-soft ring-1 ring-black/[0.06]">
        <div>
          <span className={labelCls}>1. ลูกค้าที่จะเติมเครดิตให้</span>
          {customer ? (
            <div className="flex items-center justify-between gap-3 rounded-xl bg-black/[0.03] px-4 py-3 ring-1 ring-black/[0.06]">
              <div className="min-w-0 text-sm">
                <div className="truncate font-medium">{customer.name}</div>
                <div className="truncate text-xs text-black/45">
                  {customer.username ? `@${customer.username} · ` : ""}
                  {bankName(customer.bank)} •••• {customer.accountTail} · เครดิต ฿{formatBaht(customer.balanceSatang)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCustomer(null)}
                className="shrink-0 text-xs text-black/50 underline underline-offset-4 hover:text-ink"
              >
                เปลี่ยน
              </button>
            </div>
          ) : (
            <>
              <input
                value={query}
                onChange={(e) => search(e.target.value)}
                placeholder="ค้นหาชื่อ ชื่อผู้ใช้ หรือเลขบัญชี (อย่างน้อย 2 ตัวอักษร)"
                className={inputCls}
                autoComplete="off"
              />
              {hits.length > 0 && (
                <ul className="mt-2 divide-y divide-black/[0.05] rounded-xl ring-1 ring-black/[0.07]">
                  {hits.map((hit) => (
                    <li key={hit.id}>
                      <button
                        type="button"
                        onClick={() => setCustomer(hit)}
                        className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-sm hover:bg-black/[0.03]"
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{hit.name}</span>
                          <span className="block truncate text-xs text-black/40">
                            {hit.username ? `@${hit.username} · ` : ""}
                            {bankName(hit.bank)} •••• {hit.accountTail}
                          </span>
                        </span>
                        <span className="shrink-0 text-xs text-black/45">เลือก</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {query.trim().length >= 2 && hits.length === 0 && !pending && (
                <p className="mt-2 text-xs text-black/40">ไม่พบลูกค้า</p>
              )}
            </>
          )}
        </div>

        <div>
          <label htmlFor="slip-amount" className={labelCls}>
            2. จำนวนเงินตามสลิป (บาท)
          </label>
          <input
            id="slip-amount"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            inputMode="decimal"
            required
            placeholder="เช่น 1,500.00"
            className={`${inputCls} num text-lg font-semibold`}
          />
          <p className="mt-1.5 text-xs text-black/40">เครดิตที่เติมจะเท่ากับยอดนี้ทุกสตางค์</p>
        </div>

        <div>
          <label htmlFor="slip-file" className={labelCls}>
            3. รูปสลิปที่ลูกค้าส่งมาทาง LINE
          </label>
          <input
            ref={fileInput}
            id="slip-file"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => chooseFile(e.target.files?.[0] ?? null)}
            className="block w-full text-sm text-black/60 file:mr-3 file:rounded-lg file:border-0 file:bg-black/[0.07] file:px-3.5 file:py-2 file:text-sm file:font-medium file:text-ink hover:file:bg-black/10"
          />
          <p className="mt-1.5 text-xs text-black/40">PNG, JPG หรือ WebP ไม่เกิน 6 MB สลิปใบเดิมใช้ซ้ำไม่ได้</p>
        </div>

        <div>
          <label htmlFor="slip-note" className={labelCls}>
            หมายเหตุ (ไม่บังคับ)
          </label>
          <input
            id="slip-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={120}
            placeholder="เช่น โอนจากบัญชีแม่ KBANK, ชื่อใน LINE"
            className={inputCls}
          />
        </div>

        {error && <p className={errorCls}>{error}</p>}
        <button type="submit" disabled={pending} className={btnPrimary}>
          {pending ? "กำลังบันทึก…" : "เติมเครดิต"}
        </button>
      </div>

      <div className="rounded-2xl bg-white p-6 shadow-soft ring-1 ring-black/[0.06]">
        <span className={labelCls}>ตัวอย่างสลิป</span>
        {file && preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={preview}
            alt="สลิปที่เลือก"
            className="mx-auto max-h-[640px] w-auto max-w-full rounded-xl ring-1 ring-black/10"
          />
        ) : (
          <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-black/15 text-sm text-black/35">
            ยังไม่ได้เลือกรูป
          </div>
        )}
      </div>
    </form>
  );
}
