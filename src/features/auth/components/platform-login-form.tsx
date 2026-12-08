"use client";

import { useActionState } from "react";
import { btnPrimary, errorCls, inputCls, labelCls } from "@/shared/ui/styles";
import { platformLogin } from "../actions/platform-auth.actions";

export function PlatformLoginForm() {
  const [state, action, pending] = useActionState(platformLogin, null);

  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="password" className={labelCls}>
          รหัสผ่าน
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          autoFocus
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
