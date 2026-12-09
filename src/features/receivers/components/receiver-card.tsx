"use client";

import { RescanControl } from "./rescan-control";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { bankChatName, bankMatchInfo, bankName } from "@/features/banks";
import { LineForm } from "@/features/line/components/line-form";
import type { MoneyCheck } from "@/features/line";
import { formatDateTime } from "@/shared/utils/money";
import { Badge } from "@/shared/ui/panel";
import { btnGhost } from "@/shared/ui/styles";
import { deleteReceiverAction, setPrimaryReceiverAction, toggleReceiverAction } from "../actions/receiver.actions";
import type { ReceiverAccount } from "../models/receiver.model";
import { ReceiverForm } from "./receiver-form";
import { confirmDialog } from "@/shared/ui/dialog";

const TONE = { green: "green", amber: "amber", rose: "rose", slate: "slate" } as const;

export function ReceiverCard({
  receiver,
  check,
  canEdit,
}: {
  receiver: ReceiverAccount;
  check: MoneyCheck;
  canEdit: boolean;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"view" | "edit" | "line">("view");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const info = bankMatchInfo(receiver.bank);
  const connected = check.kind !== "not_connected";

  function run(task: () => Promise<{ ok?: boolean; error?: string } | null>) {
    setError(null);
    startTransition(async () => {
      const result = await task();
      if (result?.error) setError(result.error);
      else router.refresh();
    });
  }

  return (
    <article className="rounded-2xl bg-white p-5 shadow-soft ring-1 ring-black/[0.06]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[15px] font-semibold">{receiver.label}</h3>
            {receiver.isPrimary && <Badge tone="green">บัญชีหลัก</Badge>}
            {!receiver.active && <Badge tone="slate">ปิดใช้งาน</Badge>}
          </div>
          <div className="mt-1.5 text-sm text-black/55">
            {bankName(receiver.bank)} · <span className="font-mono">{receiver.accountNo}</span>
          </div>
          <div className="text-xs text-black/40">{receiver.accountName}</div>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <Badge tone={info.mode === "sender" ? "green" : "amber"}>
            {info.mode === "sender" ? "จับคู่ด้วยชื่อผู้โอน" : "จับคู่ด้วยเศษสตางค์"}
          </Badge>
          <Badge tone={TONE[check.tone]}>{connected ? check.label : "ยังไม่เชื่อมต่อ Payment"}</Badge>
        </div>
      </div>

      {connected && (
        <p className="mt-3 text-xs text-black/40">
          ตรวจล่าสุด {check.lastPollAt ? formatDateTime(check.lastPollAt) : "—"} · เงินเข้าล่าสุด{" "}
          {check.lastDepositAt ? formatDateTime(check.lastDepositAt) : "—"}
          {check.tokenExpiresAt ? ` · token หมดอายุ ${formatDateTime(check.tokenExpiresAt)}` : ""}
        </p>
      )}

      {connected && canEdit && mode === "view" && <RescanControl receiverId={receiver.id} />}

      {error && (
        <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 ring-1 ring-rose-100 ring-inset">
          {error}
        </p>
      )}

      {mode === "view" && canEdit && (
        <div className="mt-4 flex flex-wrap gap-2 border-t border-black/[0.06] pt-4">
          <button type="button" onClick={() => setMode("line")} className={`${btnGhost} h-9 px-3 text-xs`}>
            {connected ? "จัดการการเชื่อมต่อ" : "เชื่อมต่อ Payment"}
          </button>
          <button type="button" onClick={() => setMode("edit")} className={`${btnGhost} h-9 px-3 text-xs`}>
            แก้ไข
          </button>
          {!receiver.isPrimary && receiver.active && (
            <button
              type="button"
              disabled={pending}
              onClick={() => run(() => setPrimaryReceiverAction(receiver.id))}
              className={`${btnGhost} h-9 px-3 text-xs`}
            >
              ตั้งเป็นบัญชีหลัก
            </button>
          )}
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => toggleReceiverAction(receiver.id, !receiver.active))}
            className={`${btnGhost} h-9 px-3 text-xs`}
          >
            {receiver.active ? "ปิดใช้งาน" : "เปิดใช้งาน"}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={async () => {
              const sure = await confirmDialog({
                title: `ลบบัญชี “${receiver.label}”?`,
                message: "การเชื่อมต่อของบัญชีนี้จะถูกลบด้วย รายการที่เคยบันทึกไว้ยังอยู่",
                confirmLabel: "ลบบัญชี",
                tone: "danger",
              });
              if (sure) run(() => deleteReceiverAction(receiver.id));
            }}
            className="h-9 rounded-xl px-3 text-xs text-black/45 transition hover:bg-rose-50 hover:text-rose-600"
          >
            ลบ
          </button>
        </div>
      )}

      {mode === "edit" && (
        <div className="mt-4 border-t border-black/[0.06] pt-4">
          <ReceiverForm
            receiver={receiver}
            onDone={() => {
              setMode("view");
              router.refresh();
            }}
          />
        </div>
      )}

      {mode === "line" && (
        <div className="mt-4 space-y-3 border-t border-black/[0.06] pt-4 text-sm text-black/60">
          <ol className="list-decimal space-y-1 pl-5 text-xs text-black/45">
            <li>เปิดแชตแจ้งเตือนของธนาคาร (Chrome extension) แล้วกด F12 เปิดแท็บ Network</li>
            <li>
              คลิกแชต <b>{bankChatName(receiver.bank)}</b> พิมพ์ค้นหา <code>getRecentMessagesV2</code>
            </li>
            <li>
              คลิกขวาที่ request → Copy → <b>Copy as cURL (bash)</b>
            </li>
            <li>วางในช่องด้านล่างแล้วกดเชื่อมต่อ (ทำซ้ำทุก ~7 วัน)</li>
          </ol>
          <LineForm receiverId={receiver.id} connected={connected} />
          <button
            type="button"
            onClick={() => setMode("view")}
            className="text-xs text-black/45 underline underline-offset-4"
          >
            ปิด
          </button>
        </div>
      )}
    </article>
  );
}

export function AddReceiver({ first }: { first: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(first);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-h-[120px] w-full items-center justify-center rounded-2xl border border-dashed border-black/15 text-sm font-medium text-black/50 transition hover:border-black/30 hover:text-ink"
      >
        + เพิ่มบัญชีรับเงิน
      </button>
    );
  }
  return (
    <div className="rounded-2xl bg-white p-5 shadow-soft ring-1 ring-black/[0.06]">
      <h3 className="mb-4 text-[15px] font-semibold">เพิ่มบัญชีรับเงิน</h3>
      <ReceiverForm
        onDone={() => {
          setOpen(false);
          router.refresh();
        }}
      />
    </div>
  );
}
