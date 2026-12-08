"use client";

import { useActionState, useState } from "react";
import { btnPrimary, errorCls, inputCls, labelCls } from "@/shared/ui/styles";
import { merchantRegister } from "../actions/merchant-auth.actions";

function suggestSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 30);
}

export function MerchantRegisterForm() {
  const [state, action, pending] = useActionState(merchantRegister, null);
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);

  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="name" className={labelCls}>
          ชื่อร้าน
        </label>
        <input
          id="name"
          name="name"
          required
          autoFocus
          maxLength={60}
          onChange={(e) => {
            if (!slugTouched) setSlug(suggestSlug(e.target.value));
          }}
          className={inputCls}
        />
      </div>
      <div>
        <label htmlFor="slug" className={labelCls}>
          ลิงก์ร้าน (ใช้กับหน้าลูกค้า)
        </label>
        <input
          id="slug"
          name="slug"
          required
          autoCapitalize="none"
          placeholder="เช่น my-shop"
          value={slug}
          onChange={(e) => {
            setSlugTouched(true);
            setSlug(e.target.value.toLowerCase());
          }}
          className={`${inputCls} font-mono`}
        />
        <p className="mt-1.5 text-xs text-black/40">a-z ตัวเลข และ - ยาว 3–30 ตัว เปลี่ยนภายหลังไม่ได้</p>
      </div>
      <div>
        <label htmlFor="email" className={labelCls}>
          อีเมล
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="email"
          autoCapitalize="none"
          className={inputCls}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="password" className={labelCls}>
            รหัสผ่าน
          </label>
          <input
            id="password"
            name="password"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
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
      {state?.error && <p className={errorCls}>{state.error}</p>}
      <button type="submit" disabled={pending} className={btnPrimary}>
        {pending ? "กำลังสมัคร…" : "สมัครร้านค้า"}
      </button>
    </form>
  );
}
