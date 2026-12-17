"use client";

import { useActionState } from "react";
import { btnPrimary, errorCls, inputCls, labelCls } from "@/shared/ui/styles";
import { merchantLogin, merchantVerifyCode } from "../actions/merchant-auth.actions";

export function MerchantLoginForm() {
  const [state, action, pending] = useActionState(merchantLogin, null);
  const [codeState, codeAction, codePending] = useActionState(merchantVerifyCode, null);
  const needsCode = state?.step === "code";

  if (needsCode) {
    const error = codeState?.error;
    return (
      <form action={codeAction} className="space-y-4">
        <p className="text-sm leading-relaxed text-black/60">
          ใส่รหัส 6 หลักจากแอป Authenticator ของคุณ (หรือรหัสกู้คืนหากโทรศัพท์หาย)
        </p>
        <div>
          <label htmlFor="code" className={labelCls}>
            รหัสยืนยัน
          </label>
          <input
            id="code"
            name="code"
            required
            autoFocus
            autoComplete="one-time-code"
            autoCapitalize="characters"
            className={`${inputCls} text-center font-mono text-lg tracking-[0.2em]`}
          />
        </div>
        {error && <p className={errorCls}>{error}</p>}
        <button type="submit" disabled={codePending} className={btnPrimary}>
          {codePending ? "กำลังตรวจสอบ…" : "ยืนยันและเข้าสู่ระบบ"}
        </button>
      </form>
    );
  }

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
