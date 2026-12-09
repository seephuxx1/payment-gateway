"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { bankName } from "@/features/banks";
import { Badge } from "@/shared/ui/panel";
import { formatBaht, formatDateTime } from "@/shared/utils/money";
import {
  creditEventAction,
  dismissEventAction,
  searchCustomersAction,
  type CustomerHit,
} from "../actions/review.actions";
import { confirmDialog } from "@/shared/ui/dialog";

export interface ReviewCardItem {
  id: number;
  amountSatang: number;
  receivedAt: number;
  rawText: string;
  reason: string;
  receiverLabel: string | null;
  suggestions: CustomerHit[];
}

export function ReviewCard({ item, canManage }: { item: ReviewCardItem; canManage: boolean }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<CustomerHit[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function search(value: string) {
    setQuery(value);
    if (value.trim().length < 2) return setHits([]);
    startTransition(async () => setHits(await searchCustomersAction(value)));
  }

  async function credit(customer: CustomerHit) {
    const sure = await confirmDialog({
      title: `เติมเงิน ฿${formatBaht(item.amountSatang)} ให้ ${customer.name}?`,
      message: "ระบบจะเติมเครดิตทันที และจำชื่อผู้โอนนี้ไว้ใช้จับคู่ครั้งต่อไป",
      confirmLabel: "เติมเงิน",
    });
    if (!sure) return;
    setError(null);
    startTransition(async () => {
      const result = await creditEventAction(item.id, customer.id);
      if (!result.ok) setError(result.error);
      else router.refresh();
    });
  }

  async function dismiss() {
    const sure = await confirmDialog({
      title: "ปัดรายการนี้ทิ้ง?",
      message: "จะไม่เติมเงินให้ใคร รายการนี้จะหายจากคิวตรวจสอบ",
      confirmLabel: "ปัดทิ้ง",
      tone: "danger",
    });
    if (!sure) return;
    startTransition(async () => {
      const result = await dismissEventAction(item.id);
      if (!result.ok) setError(result.error);
      else router.refresh();
    });
  }

  const candidates = query.trim().length >= 2 ? hits : item.suggestions;

  return (
    <article className="rounded-2xl bg-white p-5 shadow-soft ring-1 ring-black/[0.06]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="num text-[26px] font-semibold">฿{formatBaht(item.amountSatang)}</div>
          <div className="mt-0.5 text-xs text-black/40">
            {formatDateTime(item.receivedAt)}
            {item.receiverLabel ? ` · เข้าบัญชี ${item.receiverLabel}` : ""}
          </div>
        </div>
        <Badge tone="amber">{item.reason}</Badge>
      </div>
      <p className="mt-3 rounded-xl bg-black/[0.03] px-3.5 py-2.5 font-mono text-[11px] leading-relaxed break-words text-black/55 ring-1 ring-black/[0.05]">
        {item.rawText}
      </p>

      {canManage && (
        <div className="mt-4 space-y-3">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-black/55">
              {item.suggestions.length > 0 && query.trim().length < 2 ? "ลูกค้าที่น่าจะใช่ (ตรงเลขท้ายบัญชี)" : "เติมเงินให้ลูกค้า"}
            </label>
            <input
              value={query}
              onChange={(e) => search(e.target.value)}
              placeholder="ค้นหาชื่อ ชื่อผู้ใช้ หรือเลขบัญชี"
              className="h-10 w-full rounded-xl border border-black/10 bg-white px-3.5 text-sm outline-none transition placeholder:text-black/30 focus:border-black/40"
            />
          </div>
          {candidates.length > 0 && (
            <ul className="divide-y divide-black/[0.05] rounded-xl ring-1 ring-black/[0.07]">
              {candidates.map((customer) => (
                <li key={customer.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm">
                  <div className="min-w-0">
                    <div className="truncate font-medium">{customer.name}</div>
                    <div className="truncate text-xs text-black/40">
                      {customer.username ? `@${customer.username} · ` : ""}
                      {bankName(customer.bank)} •••• {customer.accountTail}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => credit(customer)}
                    className="shrink-0 rounded-lg bg-ink px-3 py-1.5 text-xs font-medium text-white transition hover:opacity-85 disabled:opacity-50"
                  >
                    เติมให้คนนี้
                  </button>
                </li>
              ))}
            </ul>
          )}
          {error && (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 ring-1 ring-rose-100 ring-inset">
              {error}
            </p>
          )}
          <button
            type="button"
            disabled={pending}
            onClick={dismiss}
            className="text-xs text-black/45 underline underline-offset-4 transition hover:text-rose-400"
          >
            ไม่ใช่เงินของลูกค้า ปัดทิ้ง
          </button>
        </div>
      )}
    </article>
  );
}
