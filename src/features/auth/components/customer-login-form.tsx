"use client";

import { useState, useTransition } from "react";
import { btnPrimary, errorCls, inputCls, labelCls } from "@/shared/ui/styles";
import { customerLogin } from "../actions/customer-auth.actions";

export function CustomerLoginForm({ slug }: { slug: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setError(null);
    startTransition(async () => {
      const r = await customerLogin({
        slug,
        username: String(f.get("username") ?? ""),
        password: String(f.get("password") ?? ""),
      });

      if (r) setError(r.error);
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div>
        <label htmlFor="username" className={labelCls}>
          ชื่อผู้ใช้ (login)
        </label>
        <input
          id="username"
          name="username"
          required
          autoFocus
          autoComplete="username"
          autoCapitalize="none"
          className={inputCls}
        />
      </div>
      <div>
        <label htmlFor="password" className={labelCls}>
          รหัสผ่าน (password)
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

      {error && <p className={errorCls}>{error}</p>}

      <button type="submit" disabled={pending} className={btnPrimary}>
        {pending ? "กำลังตรวจสอบ…" : "เข้าสู่ระบบ"}
      </button>
    </form>
  );
}
