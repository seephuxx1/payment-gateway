"use client";

import { useState, useTransition } from "react";
import type { ActionState } from "@/features/auth/responses/auth.response";
import { BANKS, bankMatchInfo } from "@/features/banks";
import { btnGhost, btnPrimary, errorCls, inputCls, labelCls } from "@/shared/ui/styles";
import { saveReceiverAction } from "../actions/receiver.actions";
import type { ReceiverAccount } from "../models/receiver.model";

function BankMatchNote({ code }: { code: string }) {
  const info = bankMatchInfo(code);
  return (
    <div className="mt-3 rounded-xl bg-black/[0.03] px-3.5 py-3 text-xs leading-relaxed text-black/60 ring-1 ring-black/[0.05]">
      <span
        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${
          info.mode === "sender"
            ? "bg-emerald-50 text-emerald-700 ring-emerald-600/15"
            : "bg-amber-50 text-amber-700 ring-amber-600/15"
        }`}
      >
        {info.mode === "sender" ? "จับคู่ด้วยชื่อผู้โอน" : "จับคู่ด้วยเศษสตางค์"}
      </span>
      <p className="mt-2">{info.summary}</p>
      <div className="mt-2 font-medium text-black/70">ระบบหาลูกค้าจาก</div>
      <ul className="mt-1 list-disc space-y-1 pl-4">
        {info.fields.map((field) => (
          <li key={field}>{field}</li>
        ))}
      </ul>
      {info.warning && (
        <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-2 text-amber-800 ring-1 ring-amber-100 ring-inset">
          {info.warning}
        </p>
      )}
      {info.chat && (
        <p className="mt-2">
          ต้องเชื่อมต่อแชต <span className="font-medium text-black/70">{info.chat}</span> ที่ปุ่ม &ldquo;เชื่อมต่อ Payment&rdquo;
          ของบัญชีนี้
        </p>
      )}
    </div>
  );
}

export function ReceiverForm({ receiver, onDone }: { receiver?: ReceiverAccount; onDone: () => void }) {
  const [bank, setBank] = useState(receiver?.bank ?? "");
  const [state, setState] = useState<ActionState>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await saveReceiverAction(null, formData);
      setState(result);
      if (result?.ok) onDone();
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {receiver && <input type="hidden" name="id" value={receiver.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`label-${receiver?.id ?? "new"}`} className={labelCls}>
            ชื่อเรียกบัญชี
          </label>
          <input
            id={`label-${receiver?.id ?? "new"}`}
            name="label"
            maxLength={40}
            defaultValue={receiver?.label ?? ""}
            placeholder="เช่น บัญชีหลัก, SCB ร้านสาขา 2"
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor={`bank-${receiver?.id ?? "new"}`} className={labelCls}>
            ธนาคาร
          </label>
          <select
            id={`bank-${receiver?.id ?? "new"}`}
            name="bank"
            required
            value={bank}
            onChange={(e) => setBank(e.target.value)}
            className={inputCls}
          >
            <option value="" disabled>
              เลือกธนาคาร
            </option>
            {BANKS.map((b) => (
              <option key={b.code} value={b.code}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      {bank && <BankMatchNote code={bank} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`no-${receiver?.id ?? "new"}`} className={labelCls}>
            เลขที่บัญชี
          </label>
          <input
            id={`no-${receiver?.id ?? "new"}`}
            name="accountNo"
            required
            inputMode="numeric"
            defaultValue={receiver?.accountNo ?? ""}
            placeholder="เช่น 1234567890"
            className={`${inputCls} font-mono`}
          />
        </div>
        <div>
          <label htmlFor={`name-${receiver?.id ?? "new"}`} className={labelCls}>
            ชื่อบัญชี
          </label>
          <input
            id={`name-${receiver?.id ?? "new"}`}
            name="accountName"
            required
            defaultValue={receiver?.accountName ?? ""}
            placeholder="ชื่อ นามสกุล ตามหน้าสมุดบัญชี"
            className={inputCls}
          />
        </div>
      </div>
      {state?.error && <p className={errorCls}>{state.error}</p>}
      <div className="flex items-center gap-2">
        <button type="submit" disabled={pending} className={`${btnPrimary} sm:w-auto`}>
          {pending ? "กำลังบันทึก…" : receiver ? "บันทึกการแก้ไข" : "เพิ่มบัญชี"}
        </button>
        <button type="button" onClick={onDone} disabled={pending} className={btnGhost}>
          ยกเลิก
        </button>
      </div>
    </form>
  );
}
