"use client";

import { useState, useTransition } from "react";
import { BANKS } from "@/lib/banks";
import { btnGhost, btnPrimary, errorCls, inputCls, labelCls } from "@/lib/styles";
import { saveReceiverSettings, type FormState } from "../../actions";

type Values = { bank: string; accountNo: string; accountName: string };

const EMPTY: Values = { bank: "", accountNo: "", accountName: "" };
// ช่องที่ล็อกอยู่: พื้นเทาอ่อน ตัวอักษรเข้ม อ่านง่าย แต่แก้ไม่ได้
const lockedCls = "disabled:cursor-default disabled:border-black/[0.06] disabled:bg-black/[0.025] disabled:text-ink";

export function ReceiverForm({ defaults }: { defaults: Values | null }) {
  // ค่าที่บันทึกไว้แล้ว (ใช้ย้อนกลับเมื่อกดยกเลิก) และค่าที่กำลังกรอก
  const [saved, setSaved] = useState<Values>(defaults ?? EMPTY);
  const [values, setValues] = useState<Values>(defaults ?? EMPTY);
  // ยังไม่เคยตั้งค่า -> เปิดให้กรอกเลย; ตั้งค่าแล้ว -> ล็อกไว้จนกว่าจะกด "แก้ไข"
  const [editing, setEditing] = useState(defaults === null);
  const [state, setState] = useState<FormState>(null);
  const [pending, startTransition] = useTransition();

  const set = (key: keyof Values) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setValues((v) => ({ ...v, [key]: e.target.value }));

  function startEdit() {
    setState(null);
    setEditing(true);
  }

  function cancel() {
    setValues(saved);
    setState(null);
    setEditing(false);
  }

  // ใช้ onSubmit แทน <form action> เพราะ React 19 จะ reset ฟอร์ม (รวมถึง select) หลัง action จบ
  // ทำให้ค่าที่กรอกหายเมื่อมี error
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
        // type="button" เพื่อไม่ให้การกดแก้ไขไปส่งฟอร์มโดยไม่ตั้งใจ
        <button type="button" onClick={startEdit} className={btnGhost}>
          แก้ไข
        </button>
      )}
    </form>
  );
}
