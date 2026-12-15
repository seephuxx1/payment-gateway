"use client";

import { useActionState } from "react";
import type { ActionState } from "@/features/auth/responses/auth.response";
import { btnPrimary, errorCls, inputCls, labelCls } from "@/shared/ui/styles";
import {
  changePassword,
  updateDepositLimits,
  updateShopName,
  updateWithdrawSettings,
} from "../actions/account.actions";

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

export function WithdrawSettingsForm(props: {
  enabled: boolean;
  feeBps: number;
  feeFixedSatang: number;
  min: number;
  max: number;
}) {
  const [state, action, pending] = useActionState(updateWithdrawSettings, null);
  return (
    <form action={action} className="space-y-4 px-5 py-5">
      <label className="flex items-center gap-3 text-sm">
        <input
          type="checkbox"
          name="enabled"
          defaultChecked={props.enabled}
          className="h-4 w-4 shrink-0 accent-sky-500"
        />
        เปิดให้ลูกค้าถอนเครดิตเป็นเงินเข้าบัญชีที่ลงทะเบียน
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="wMin" className={labelCls}>
            ถอนขั้นต่ำ (บาท)
          </label>
          <input id="wMin" name="min" defaultValue={props.min / 100} inputMode="decimal" className={inputCls} />
        </div>
        <div>
          <label htmlFor="wMax" className={labelCls}>
            ถอนสูงสุดต่อครั้ง (บาท)
          </label>
          <input id="wMax" name="max" defaultValue={props.max / 100} inputMode="decimal" className={inputCls} />
        </div>
        <div>
          <label htmlFor="wFee" className={labelCls}>
            ค่าธรรมเนียมถอน (%)
          </label>
          <input
            id="wFee"
            name="feePercent"
            defaultValue={props.feeBps / 100}
            inputMode="decimal"
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor="wFix" className={labelCls}>
            ค่าธรรมเนียมคงที่ (บาท)
          </label>
          <input
            id="wFix"
            name="feeFixed"
            defaultValue={props.feeFixedSatang / 100}
            inputMode="decimal"
            className={inputCls}
          />
        </div>
      </div>
      <Feedback state={state} />
      <button type="submit" disabled={pending} className={`${btnPrimary} sm:w-auto`}>
        {pending ? "กำลังบันทึก…" : "บันทึกการตั้งค่าถอน"}
      </button>
    </form>
  );
}

export function DepositLimitsForm(props: { min: number; max: number }) {
  const [state, action, pending] = useActionState(updateDepositLimits, null);
  return (
    <form action={action} className="space-y-4 px-5 py-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="dMin" className={labelCls}>
            ฝากขั้นต่ำต่อรายการ (บาท)
          </label>
          <input id="dMin" name="min" defaultValue={props.min / 100} inputMode="decimal" className={inputCls} />
        </div>
        <div>
          <label htmlFor="dMax" className={labelCls}>
            ฝากสูงสุดต่อรายการ (บาท)
          </label>
          <input id="dMax" name="max" defaultValue={props.max / 100} inputMode="decimal" className={inputCls} />
        </div>
      </div>
      <Feedback state={state} />
      <button type="submit" disabled={pending} className={`${btnPrimary} sm:w-auto`}>
        {pending ? "กำลังบันทึก…" : "บันทึกวงเงินฝาก"}
      </button>
    </form>
  );
}
