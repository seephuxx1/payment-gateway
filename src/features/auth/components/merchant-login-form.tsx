"use client";

import { useActionState } from "react";
import { btnPrimary, errorCls, inputCls, labelCls } from "@/shared/ui/styles";
import { merchantLogin } from "../actions/merchant-auth.actions";

export function MerchantLoginForm() {
  const [state, action, pending] = useActionState(merchantLogin, null);

  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="email" className={labelCls}>
          อีเมล
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          autoFocus
          autoComplete="email"
          autoCapitalize="none"
          className={inputCls}
        />
      </div>
      <div>
        <label htmlFor="password" className={labelCls}>
          รหัสผ่าน
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          autoComplete="current-password"
          className={inputCls}
        />
      </div>
      {state?.error && <p className={errorCls}>{state.error}</p>}
      <button type="submit" disabled={pending} className={btnPrimary}>
        {pending ? "กำลังตรวจสอบ…" : "เข้าสู่ระบบ"}
      </button>
    </form>
  );
}
