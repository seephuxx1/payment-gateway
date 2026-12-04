"use client";

import { useState, useTransition } from "react";
import type { ActionState } from "@/features/auth/responses/auth.response";
import { BANKS, bankMatchInfo } from "@/features/banks";
import { btnGhost, btnPrimary, errorCls, inputCls, labelCls } from "@/shared/ui/styles";
import { useReceiverBank } from "./receiver-bank-context";
import { saveReceiverSettings } from "../actions/settings.actions";
import type { Receiver } from "../models/receiver.model";

type Values = Receiver;

const EMPTY: Values = { bank: "", accountNo: "", accountName: "" };

const lockedCls = "disabled:cursor-default disabled:border-black/[0.06] disabled:bg-black/[0.025] disabled:text-ink";

export function ReceiverForm({ defaults }: { defaults: Values | null }) {
  const [saved, setSaved] = useState<Values>(defaults ?? EMPTY);
  const [values, setValues] = useState<Values>(defaults ?? EMPTY);

  const [editing, setEditing] = useState(defaults === null);
  const [state, setState] = useState<ActionState>(null);
  const [pending, startTransition] = useTransition();
  const { setBank } = useReceiverBank();

  const set = (key: keyof Values) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const value = e.target.value;
    setValues((v) => ({ ...v, [key]: value }));
    if (key === "bank") setBank(value);
  };

  function startEdit() {
    setState(null);
    setEditing(true);
  }

  function cancel() {
    setValues(saved);
    setBank(saved.bank);
    setState(null);
    setEditing(false);
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing) return;
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await saveReceiverSettings(null, formData);
      setState(result);
      if (result?.ok) {
        setSaved(values);
        setEditing(false);
      }
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4 px-5 py-5">
      <fieldset disabled={!editing || pending} className="min-w-0 space-y-4">
        <div>
          <label htmlFor="bank" className={labelCls}>
            ธนาคาร
          </label>
          <select
            id="bank"
            name="bank"
            required
            value={values.bank}
            onChange={set("bank")}
            className={`${inputCls} ${lockedCls}`}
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
          {values.bank && <BankMatchNote code={values.bank} />}
        </div>

        <div>
          <label htmlFor="accountNo" className={labelCls}>
            เลขที่บัญชี
          </label>
          <input
            id="accountNo"
            name="accountNo"
            required
            inputMode="numeric"
            placeholder="เช่น 1234567890"
            value={values.accountNo}
            onChange={set("accountNo")}
            className={`${inputCls} ${lockedCls} font-mono`}
          />
        </div>

        <div>
          <label htmlFor="accountName" className={labelCls}>
            ชื่อบัญชี
          </label>
          <input
            id="accountName"
            name="accountName"
            required
            placeholder="ชื่อ นามสกุล ตามหน้าสมุดบัญชี"
            value={values.accountName}
            onChange={set("accountName")}
            className={`${inputCls} ${lockedCls}`}
          />
        </div>
      </fieldset>

      {state?.error && <p className={errorCls}>{state.error}</p>}
      {state?.ok && !editing && (
        <p className="rounded-xl bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-700 ring-1 ring-inset ring-emerald-100">
          บันทึกแล้ว
        </p>
      )}

      {editing ? (
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" disabled={pending} className={`${btnPrimary} sm:w-auto`}>
            {pending ? "กำลังบันทึก…" : "บันทึก"}
          </button>
          {saved.bank ? (
            <button type="button" onClick={cancel} disabled={pending} className={btnGhost}>
              ยกเลิก
            </button>
          ) : null}
        </div>
      ) : (
        <button type="button" onClick={startEdit} className={btnGhost}>
          แก้ไข
        </button>
      )}
    </form>
  );
}

function BankMatchNote({ code }: { code: string }) {
  const info = bankMatchInfo(code);
  return (
    <div className="mt-3 rounded-xl bg-black/[0.03] px-3.5 py-3 text-xs leading-relaxed text-black/60 ring-1 ring-black/[0.05]">
      <div className="flex items-center gap-2 text-ink">
        <span
          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${
            info.mode === "sender"
              ? "bg-emerald-50 text-emerald-700 ring-emerald-600/15"
              : "bg-amber-50 text-amber-700 ring-amber-600/15"
          }`}
        >
          {info.mode === "sender" ? "จับคู่ด้วยชื่อผู้โอน" : "จับคู่ด้วยเศษสตางค์"}
        </span>
      </div>
      <p className="mt-2">{info.summary}</p>
      <div className="mt-2 font-medium text-black/70">ระบบหาลูกค้าจาก</div>
      <ul className="mt-1 list-disc space-y-1 pl-4">
        {info.fields.map((field) => (
          <li key={field}>{field}</li>
        ))}
      </ul>
      {info.warning && (
        <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-2 text-amber-800 ring-1 ring-inset ring-amber-100">
          {info.warning}
        </p>
      )}
      {info.chat && (
        <p className="mt-2">
          ต้องเชื่อมต่อแชต <span className="font-medium text-black/70">{info.chat}</span> ใน LINE ที่ช่องเชื่อมต่อ LINE ด้านขวา
        </p>
      )}
    </div>
  );
}
