"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { formatDateTime } from "@/shared/utils/money";
import { retryDeliveryAction } from "../actions/payment.actions";

export interface DeliveryItem {
  id: number;
  event: string;
  url: string;
  state: "pending" | "sent" | "failed";
  attempts: number;
  lastStatus: number | null;
  lastError: string | null;
  createdAt: number;
}

const STATE = {
  sent: { label: "ส่งสำเร็จ", cls: "text-emerald-400" },
  pending: { label: "รอส่ง/ลองใหม่", cls: "text-amber-400" },
  failed: { label: "ส่งไม่สำเร็จ", cls: "text-rose-400" },
} as const;

export function DeliveryList({
  items,
  depositId,
  canRetry,
}: {
  items: DeliveryItem[];
  depositId: number;
  canRetry: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <ul className="divide-y divide-black/[0.05]">
      {items.map((item) => (
        <li key={item.id} className="flex items-start justify-between gap-3 px-5 py-3 text-sm">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs">{item.event}</span>
              <span className={`text-xs ${STATE[item.state].cls}`}>{STATE[item.state].label}</span>
            </div>
            <div className="mt-0.5 truncate font-mono text-[11px] text-black/40">{item.url}</div>
            <div className="mt-0.5 text-[11px] text-black/35">
              {formatDateTime(item.createdAt)} · ลอง {item.attempts} ครั้ง
              {item.lastStatus ? ` · HTTP ${item.lastStatus}` : ""}
              {item.lastError ? ` · ${item.lastError}` : ""}
            </div>
          </div>
          {canRetry && item.state !== "sent" && (
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  await retryDeliveryAction(item.id, depositId);
                  router.refresh();
                })
              }
              className="shrink-0 rounded-lg px-2.5 py-1 text-xs text-black/55 ring-1 ring-black/10 hover:text-ink"
            >
              ส่งซ้ำ
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
