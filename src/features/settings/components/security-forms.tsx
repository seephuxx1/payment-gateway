"use client";

import { useRouter } from "next/navigation";
import { useActionState, useState, useTransition } from "react";
import { copyText } from "@/shared/utils/clipboard";
import { confirmDialog } from "@/shared/ui/dialog";
import { btnGhost, btnPrimary, errorCls, inputCls, labelCls, noticeCls } from "@/shared/ui/styles";
import { formatDateTime } from "@/shared/utils/money";
import {
  beginTwoFactorAction,
  confirmTwoFactorAction,
  disableTwoFactorAction,
  regenerateRecoveryAction,
  updateAdminIpsAction,
} from "../actions/security.actions";

function RecoveryCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-3">
      <p className={noticeCls}>เก็บรหัสกู้คืนชุดนี้ไว้ในที่ปลอดภัย ใช้เข้าระบบเมื่อโทรศัพท์หาย (ใช้ได้รหัสละครั้ง) และจะไม่แสดงให้เห็นอีก</p>
      <ul className="grid grid-cols-2 gap-2 rounded-xl bg-black/[0.04] p-4 font-mono text-sm ring-1 ring-black/[0.06]">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={async () => {
            if (await copyText(codes.join("\n"))) setCopied(true);
          }}
          className={`${btnGhost} h-9 px-3 text-xs`}
        >
          {copied ? "คัดลอกแล้ว ✓" : "คัดลอกทั้งหมด"}
        </button>
        <button type="button" onClick={onDone} className={`${btnPrimary} h-9 w-auto px-4 text-xs`}>
          เก็บแล้ว เสร็จสิ้น
        </button>
      </div>
    </div>
  );
}

export function TwoFactorCard({
  enabled,
  enabledAt,
  recoveryLeft,
}: {
  enabled: boolean;
  enabledAt: number | null;
  recoveryLeft: number;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [setup, setSetup] = useState<{ secret: string; qr: string } | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [mode, setMode] = useState<"disable" | "regenerate" | null>(null);

  function start() {
    setError(null);
    startTransition(async () => {
      const result = await beginTwoFactorAction();
      if (!result.ok) return setError(result.error);
      setSetup({ secret: result.secret, qr: result.qr });
    });
  }

  function confirm() {
    setError(null);
    startTransition(async () => {
      const result = await confirmTwoFactorAction(code);
      if (!result.ok) return setError(result.error);
      setSetup(null);
      setCode("");
      setCodes(result.recoveryCodes);
      router.refresh();
    });
  }

  function withCode(kind: "disable" | "regenerate") {
    setError(null);
    startTransition(async () => {
      if (kind === "disable") {
        const sure = await confirmDialog({
          title: "ปิดการยืนยันตัวตน 2 ขั้น?",
          message: "บัญชีนี้จะเข้าระบบด้วยรหัสผ่านอย่างเดียวอีกครั้ง",
          confirmLabel: "ปิด 2FA",
          tone: "danger",
        });
        if (!sure) return;
        const result = await disableTwoFactorAction(code);
        if (!result.ok) return setError(result.error ?? "ไม่สำเร็จ");
        setMode(null);
      } else {
        const result = await regenerateRecoveryAction(code);
        if (!result.ok) return setError(result.error);
        setCodes(result.recoveryCodes);
        setMode(null);
      }
      setCode("");
      router.refresh();
    });
  }

  if (codes)
    return (
      <div className="px-5 py-5">
        <RecoveryCodes codes={codes} onDone={() => setCodes(null)} />
      </div>
    );

  return (
    <div className="space-y-4 px-5 py-5 text-sm">
      {!enabled && !setup && (
        <>
          <p className="leading-relaxed text-black/60">
            ป้องกันบัญชีนี้ด้วยรหัส 6 หลักจากแอป Authenticator (Google Authenticator, Microsoft Authenticator, 1Password ฯลฯ)
            นอกจากรหัสผ่านแล้ว ต้องใส่รหัสจากแอปทุกครั้งที่เข้าระบบ
          </p>
          {error && <p className={errorCls}>{error}</p>}
          <button type="button" disabled={pending} onClick={start} className={`${btnPrimary} sm:w-auto`}>
            {pending ? "กำลังเตรียม…" : "เปิดใช้ 2FA"}
          </button>
        </>
      )}

      {!enabled && setup && (
        <div className="space-y-4">
          <ol className="list-decimal space-y-1 pl-5 leading-relaxed text-black/60">
            <li>เปิดแอป Authenticator แล้วสแกน QR นี้ (หรือกรอกรหัสลับด้านล่างเอง)</li>
            <li>ใส่รหัส 6 หลักที่แอปแสดง เพื่อยืนยันว่าตั้งค่าสำเร็จ</li>
          </ol>
          <div className="flex flex-wrap items-center gap-5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={setup.qr} alt="QR สำหรับตั้งค่า 2FA" width={176} height={176} className="rounded-xl bg-[#fff] p-2" />
            <div className="min-w-0 space-y-1.5">
              <div className="text-xs text-black/45">รหัสลับ (กรอกเองในแอป)</div>
              <code className="block rounded-lg bg-black/[0.05] px-3 py-2 font-mono text-xs break-all">
                {setup.secret}
              </code>
            </div>
          </div>
          <div className="max-w-xs">
            <label htmlFor="totp-confirm" className={labelCls}>
              รหัส 6 หลัก
            </label>
            <input
              id="totp-confirm"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={7}
              className={`${inputCls} num text-center font-mono text-lg tracking-[0.3em]`}
            />
          </div>
          {error && <p className={errorCls}>{error}</p>}
          <div className="flex gap-2">
            <button
              type="button"
              disabled={pending || code.replace(/\s/g, "").length < 6}
              onClick={confirm}
              className={`${btnPrimary} sm:w-auto`}
            >
              {pending ? "กำลังตรวจ…" : "ยืนยันและเปิดใช้"}
            </button>
            <button type="button" onClick={() => setSetup(null)} className={btnGhost}>
              ยกเลิก
            </button>
          </div>
        </div>
      )}

      {enabled && (
        <div className="space-y-4">
          <p className="flex flex-wrap items-center gap-2 text-emerald-700">
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold ring-1 ring-emerald-600/20 ring-inset">
              เปิดอยู่
            </span>
            {enabledAt ? <span className="text-xs text-black/45">ตั้งแต่ {formatDateTime(enabledAt)}</span> : null}
          </p>
          <p className="text-xs text-black/50">รหัสกู้คืนที่ยังไม่ได้ใช้: {recoveryLeft} ชุด</p>

          {mode === null ? (
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setMode("regenerate")} className={`${btnGhost} h-9 px-3 text-xs`}>
                สร้างรหัสกู้คืนชุดใหม่
              </button>
              <button
                type="button"
                onClick={() => setMode("disable")}
                className="h-9 rounded-xl px-3 text-xs text-rose-600 transition hover:bg-rose-50"
              >
                ปิด 2FA
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="max-w-xs">
                <label htmlFor="totp-action" className={labelCls}>
                  ใส่รหัสจากแอป (หรือรหัสกู้คืน) เพื่อยืนยัน
                </label>
                <input
                  id="totp-action"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  autoComplete="one-time-code"
                  className={`${inputCls} text-center font-mono`}
                />
              </div>
              {error && <p className={errorCls}>{error}</p>}
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={pending || !code.trim()}
                  onClick={() => withCode(mode)}
                  className={`${btnPrimary} h-9 w-auto px-4 text-xs`}
                >
                  {mode === "disable" ? "ปิด 2FA" : "สร้างชุดใหม่"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode(null);
                    setCode("");
                    setError(null);
                  }}
                  className={`${btnGhost} h-9 px-3 text-xs`}
                >
                  ยกเลิก
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function AdminIpForm({ rules, currentIp }: { rules: string[]; currentIp: string | null }) {
  const [state, action, pending] = useActionState(updateAdminIpsAction, null);
  return (
    <form action={action} className="space-y-4 px-5 py-5 text-sm">
      <p className="leading-relaxed text-black/60">
        จำกัดให้เข้าหลังบ้านได้เฉพาะจากไอพีที่ระบุ (เช่น ไอพีสำนักงาน หรือ VPN) คนที่ล็อกอินจากที่อื่นจะเข้าไม่ได้แม้รู้รหัสผ่าน เว้นว่างไว้ = ไม่จำกัด
      </p>
      <div className="rounded-xl bg-black/[0.04] px-3.5 py-2.5 text-xs ring-1 ring-black/[0.06]">
        ไอพีที่คุณใช้อยู่ตอนนี้: <code className="font-mono font-semibold">{currentIp ?? "ไม่ทราบ"}</code>
      </div>
      <div>
        <label htmlFor="admin-ips" className={labelCls}>
          ไอพีที่อนุญาต (หนึ่งบรรทัดต่อหนึ่งไอพี หรือเป็นช่วง เช่น 203.0.113.0/24)
        </label>
        <textarea
          id="admin-ips"
          name="ips"
          rows={3}
          defaultValue={rules.join("\n")}
          placeholder={currentIp ?? "203.0.113.10"}
          className={`${inputCls} h-auto py-2.5 font-mono text-xs`}
        />
      </div>
      {state?.error && <p className={errorCls}>{state.error}</p>}
      {state?.ok && <p className={noticeCls}>บันทึกแล้ว</p>}
      <button type="submit" disabled={pending} className={`${btnPrimary} sm:w-auto`}>
        {pending ? "กำลังบันทึก…" : "บันทึกการจำกัดไอพี"}
      </button>
      <p className="text-xs leading-relaxed text-black/40">
        ถ้าตั้งผิดจนเข้าไม่ได้ ให้ผู้ดูแลเซิร์ฟเวอร์รัน <code className="font-mono">scripts/reset-admin-ips.ts</code> เพื่อล้างค่านี้
      </p>
    </form>
  );
}
