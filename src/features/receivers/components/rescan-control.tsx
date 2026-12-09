"use client";

import { useState, useTransition } from "react";
import { rescanReceiverAction } from "@/features/line/actions/line.actions";
import { btnGhost } from "@/shared/ui/styles";

const OPTIONS = [
  { hours: 1, label: "1 ชม." },
  { hours: 6, label: "6 ชม." },
  { hours: 24, label: "24 ชม." },
  { hours: 72, label: "3 วัน" },
];

/** Re-reads the last hours of the bank chat and credits anything the system missed. Never credits twice. */
export function RescanControl({ receiverId }: { receiverId: number }) {
  const [hours, setHours] = useState(6);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="mt-3 rounded-xl bg-black/[0.03] p-3 ring-1 ring-black/[0.05]">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-medium">ตรวจเงินเข้าย้อนหลัง</span>
        <select
          value={hours}
          onChange={(event) => setHours(Number(event.target.value))}
          className="h-8 rounded-lg border border-black/10 bg-white px-2 text-xs"
          aria-label="ช่วงเวลาที่ตรวจย้อนหลัง"
        >
          {OPTIONS.map((option) => (
            <option key={option.hours} value={option.hours}>
              {option.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={pending}
          onClick={() => startTransition(async () => setResult(await rescanReceiverAction(receiverId, hours)))}
          className={`${btnGhost} h-8 px-3 text-xs`}
        >
          {pending ? "กำลังตรวจ…" : "ตรวจตอนนี้"}
        </button>
      </div>
      <p className="mt-1.5 text-[11px] text-black/40">
        ใช้หลังเซิร์ฟเวอร์หรือการเชื่อมต่อขัดข้อง ระบบเติมเฉพาะยอดที่ยังไม่เคยเติม รายการที่เติมแล้วไม่ถูกเติมซ้ำ (ระบบตรวจย้อนหลังอัตโนมัติอยู่แล้ว
        ปุ่มนี้ใช้เมื่อต้องการบังคับตรวจ — ถ้าเคยลบประวัติรายการฝาก ยอดเก่าในแชตอาจถูกเติมอีก)
      </p>
      {result && (
        <p className={`mt-2 text-xs ${result.ok ? "text-emerald-300" : "text-rose-300"}`} role="status">
          {result.message}
        </p>
      )}
    </div>
  );
}
