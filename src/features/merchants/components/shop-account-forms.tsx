"use client";

import { useActionState } from "react";
import type { ActionState } from "@/features/auth/responses/auth.response";
import { btnPrimary, errorCls, inputCls, labelCls } from "@/shared/ui/styles";
import { changePassword, updateShopName } from "../actions/account.actions";

const okCls = "rounded-xl bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-700 ring-1 ring-inset ring-emerald-100";

function Feedback({ state }: { state: ActionState }) {
  if (state?.error) return <p className={errorCls}>{state.error}</p>;
  if (state?.ok) return <p className={okCls}>บันทึกแล้ว</p>;
  return null;
}

export function ShopNameForm({ name, slug, email }: { name: string; slug: string; email: string }) {
  const [state, action, pending] = useActionState(updateShopName, null);
  return (
    <form action={action} className="space-y-4 px-5 py-5">
      <div>
        <label htmlFor="shopName" className={labelCls}>
          ชื่อร้าน
        </label>
        <input id="shopName" name="name" required maxLength={60} defaultValue={name} className={inputCls} />
      </div>
      <dl className="space-y-1.5 text-xs text-black/50">
        <div className="flex justify-between gap-3">
          <dt>อีเมล</dt>
          <dd className="truncate font-mono text-black/70">{email}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt>ลิงก์ร้าน</dt>
          <dd className="truncate font-mono text-black/70">/s/{slug}</dd>
        </div>
      </dl>
      <Feedback state={state} />
      <button type="submit" disabled={pending} className={`${btnPrimary} sm:w-auto`}>
        {pending ? "กำลังบันทึก…" : "บันทึกชื่อร้าน"}
      </button>
    </form>
  );
}

export function PasswordForm() {
  const [state, action, pending] = useActionState(changePassword, null);
  return (
    <form action={action} className="space-y-4 px-5 py-5">
      <div>
        <label htmlFor="currentPassword" className={labelCls}>
          รหัสผ่านปัจจุบัน
        </label>
        <input
          id="currentPassword"
          name="currentPassword"
          type="password"
          required
          autoComplete="current-password"
          className={inputCls}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="newPassword" className={labelCls}>
            รหัสผ่านใหม่
          </label>
          <input
            id="newPassword"
            name="newPassword"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor="confirmNewPassword" className={labelCls}>
            ยืนยัน
          </label>
          <input
            id="confirmNewPassword"
            name="confirmPassword"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            className={inputCls}
          />
        </div>
      </div>
      <Feedback state={state} />
      <button type="submit" disabled={pending} className={`${btnPrimary} sm:w-auto`}>
        {pending ? "กำลังบันทึก…" : "เปลี่ยนรหัสผ่าน"}
      </button>
    </form>
  );
}
