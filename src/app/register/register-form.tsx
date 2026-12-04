"use client";

import { useState, useTransition } from "react";
import { BANKS } from "@/lib/banks";
import { btnPrimary, errorCls, inputCls, labelCls } from "@/lib/styles";
import { signup } from "./actions";

export function RegisterForm() {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // ใช้ onSubmit แทน <form action> เพื่อไม่ให้ React ล้างช่องกรอก (โดยเฉพาะ select) เมื่อมี error
  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setError(null);
    startTransition(async () => {
      const r = await signup({
        firstName: String(f.get("firstName") ?? ""),
        lastName: String(f.get("lastName") ?? ""),
        username: String(f.get("username") ?? ""),
        password: String(f.get("password") ?? ""),
        confirmPassword: String(f.get("confirmPassword") ?? ""),
        bank: String(f.get("bank") ?? ""),
        accountNo: String(f.get("accountNo") ?? ""),
      });
      // สำเร็จจะ redirect ไป /wallet — ถึงบรรทัดนี้แปลว่ามี error
      if (r) setError(r.error);
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="firstName" className={labelCls}>
            ชื่อ
          </label>
          <input id="firstName" name="firstName" required autoComplete="given-name" className={inputCls} />
        </div>
        <div>
          <label htmlFor="lastName" className={labelCls}>
            นามสกุล
          </label>
          <input id="lastName" name="lastName" required autoComplete="family-name" className={inputCls} />
        </div>
      </div>

      <div>
        <label htmlFor="username" className={labelCls}>
          ชื่อผู้ใช้ (login)
        </label>
        <input
          id="username"
          name="username"
          required
          minLength={4}
          maxLength={20}
          autoComplete="username"
          autoCapitalize="none"
          placeholder="a-z ตัวเลข _ . (4–20 ตัว)"
          className={inputCls}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="password" className={labelCls}>
            รหัสผ่าน (password)
          </label>
          <input
            id="password"
            name="password"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            placeholder="อย่างน้อย 8 ตัว"
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor="confirmPassword" className={labelCls}>
            ยืนยันรหัสผ่าน
          </label>
          <input
            id="confirmPassword"
            name="confirmPassword"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            className={inputCls}
          />
        </div>
      </div>

      <div>
        <label htmlFor="bank" className={labelCls}>
          ธนาคารของคุณ
        </label>
        <select id="bank" name="bank" required defaultValue="" className={inputCls}>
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
          className={`${inputCls} font-mono`}
        />
        <p className="mt-1.5 text-xs text-black/40">ใช้เป็นบัญชีของคุณในการฝากและตรวจสอบรายการ</p>
      </div>

      {error && <p className={errorCls}>{error}</p>}

      <button type="submit" disabled={pending} className={btnPrimary}>
        {pending ? "กำลังสมัคร…" : "สมัครใช้งาน"}
      </button>
    </form>
  );
}
