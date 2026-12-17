"use client";

import { copyText } from "@/shared/utils/clipboard";
import { useActionState, useState } from "react";
import { ConfirmForm } from "@/shared/ui/confirm-form";
import { btnGhost, btnPrimary, errorCls, inputCls, noticeCls } from "@/shared/ui/styles";
import { formatDateTime } from "@/shared/utils/money";
import { API_KEY_SCOPES } from "../constants/api-scopes";
import { createApiKeyAction, revokeApiKeyAction } from "../actions/api-key.actions";
import type { KeyActionState } from "../responses/api-key.response";

export interface ApiKeyItem {
  id: number;
  label: string;
  prefix: string;
  createdAt: number;
  lastUsedAt: number | null;
  revokedAt: number | null;
  scopes: string[];
}

function CopyButton({ value, label = "คัดลอก" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        if (!(await copyText(value))) return;
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className={`${btnGhost} h-9 shrink-0 px-3 text-xs`}
    >
      {copied ? "คัดลอกแล้ว ✓" : label}
    </button>
  );
}

export function ApiKeyManager({
  keys,
  createAction = createApiKeyAction,
  revokeAction = revokeApiKeyAction,
  createLabel = "สร้าง API key ใหม่",
}: {
  keys: ApiKeyItem[];
  createAction?: (previous: KeyActionState, formData: FormData) => Promise<KeyActionState>;
  revokeAction?: (formData: FormData) => Promise<void>;
  createLabel?: string;
}) {
  const [state, action, pending] = useActionState(createAction, null);

  return (
    <div className="space-y-5 px-5 py-5">
      <form action={action} className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            name="label"
            maxLength={40}
            placeholder="ชื่อ key เช่น เว็บหลัก"
            className={`${inputCls} sm:max-w-xs`}
            aria-label="ชื่อ key"
          />
          <button type="submit" disabled={pending} className={`${btnPrimary} sm:w-auto`}>
            {pending ? "กำลังสร้าง…" : createLabel}
          </button>
        </div>
        <fieldset>
          <legend className="mb-2 text-xs font-medium text-black/55">สิทธิ์ของ key</legend>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {API_KEY_SCOPES.map((scope) => (
              <label
                key={scope.key}
                className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm hover:bg-black/[0.04]"
              >
                <input
                  type="checkbox"
                  name="scope"
                  value={scope.key}
                  defaultChecked
                  className="h-4 w-4 shrink-0 accent-sky-500"
                />
                <span>{scope.label}</span>
                <code className="ml-auto font-mono text-[10px] text-black/35">{scope.key}</code>
              </label>
            ))}
          </div>
        </fieldset>
      </form>

      {state?.error && <p className={errorCls}>{state.error}</p>}

      {state?.key && (
        <div className={`${noticeCls} space-y-2`}>
          <p className="font-medium">คัดลอก key นี้เก็บไว้ตอนนี้ เพราะจะไม่แสดงให้เห็นอีก</p>
          <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-lg bg-white px-3 py-2 font-mono text-xs text-ink ring-1 ring-sky-200">
              {state.key}
            </code>
            <CopyButton value={state.key} />
          </div>
        </div>
      )}

      {keys.length === 0 ? (
        <p className="py-6 text-center text-sm text-black/35">ยังไม่มี API key — สร้างอันแรกด้านบน</p>
      ) : (
        <ul className="divide-y divide-black/[0.06] rounded-2xl ring-1 ring-black/[0.06]">
          {keys.map((key) => (
            <li key={key.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-medium">{key.label}</span>
                  <code className="rounded-md bg-black/[0.05] px-1.5 py-0.5 font-mono text-xs">{key.prefix}…</code>
                  {key.revokedAt && (
                    <span className="rounded-full bg-black/[0.05] px-2 py-0.5 text-[11px] text-black/50">ยกเลิกแล้ว</span>
                  )}
                </div>
                <div className="mt-1 flex flex-wrap gap-1">
                  {key.scopes.map((scope) => (
                    <code
                      key={scope}
                      className="rounded bg-black/[0.05] px-1.5 py-0.5 font-mono text-[10px] text-black/50"
                    >
                      {scope}
                    </code>
                  ))}
                </div>
                <div className="mt-1 text-xs text-black/40">
                  สร้างเมื่อ {formatDateTime(key.createdAt)} ·{" "}
                  {key.lastUsedAt ? `ใช้ล่าสุด ${formatDateTime(key.lastUsedAt)}` : "ยังไม่เคยใช้"}
                </div>
              </div>
              {!key.revokedAt && (
                <ConfirmForm
                  action={revokeAction}
                  dialog={{
                    title: `ยกเลิก key “${key.label}”?`,
                    message: "เว็บที่ใช้ key นี้จะเรียก API ไม่ได้ทันที และกู้คืนไม่ได้",
                    confirmLabel: "ยกเลิก key",
                    tone: "danger",
                  }}
                >
                  <input type="hidden" name="id" value={key.id} />
                  <button
                    type="submit"
                    className="rounded-xl px-3 py-2 text-xs text-black/50 transition hover:bg-rose-50 hover:text-rose-600"
                  >
                    ยกเลิก key
                  </button>
                </ConfirmForm>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function WebhookSecret({ secret, rotate }: { secret: string; rotate: () => Promise<void> }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="space-y-3 px-5 py-5 text-sm text-black/60">
      <p className="text-xs leading-relaxed text-black/45">
        ใช้ตรวจลายเซ็น <code className="font-mono">x-signature</code> ของ webhook ที่ระบบส่งไปยังเว็บคุณ (และใช้เซ็นเมื่อ
        ส่งข้อความธนาคารเข้า <code className="font-mono">/api/webhooks/bank</code>) ห้ามเปิดเผย
      </p>
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-lg bg-black/[0.04] px-3 py-2 font-mono text-xs text-ink">
          {shown ? secret : "•".repeat(32)}
        </code>
        <button type="button" onClick={() => setShown((v) => !v)} className={`${btnGhost} h-9 shrink-0 px-3 text-xs`}>
          {shown ? "ซ่อน" : "แสดง"}
        </button>
        <CopyButton value={secret} />
      </div>
      <ConfirmForm
        action={rotate}
        dialog={{
          title: "สร้าง Webhook secret ใหม่?",
          message: "secret เดิมใช้ตรวจลายเซ็นไม่ได้ทันที ต้องอัปเดตค่าในเว็บของคุณให้ตรงกัน",
          confirmLabel: "สร้างใหม่",
          tone: "danger",
        }}
      >
        <button type="submit" className="text-xs text-black/45 underline underline-offset-4 hover:text-rose-600">
          สร้าง secret ใหม่ (ตัวเดิมใช้ไม่ได้ทันที)
        </button>
      </ConfirmForm>
    </div>
  );
}
