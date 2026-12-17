"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Badge, Card } from "@/shared/ui/panel";
import { btnGhost, btnPrimary, errorCls, inputCls, labelCls } from "@/shared/ui/styles";
import { formatDateTime } from "@/shared/utils/money";
import {
  deleteEndpointAction,
  retryDeliveryPanelAction,
  rotateEndpointSecretAction,
  saveEndpointAction,
  testEndpointAction,
  toggleEndpointAction,
  type WebhookActionResult,
} from "../actions/webhook.actions";
import { confirmDialog } from "@/shared/ui/dialog";

export interface EndpointItem {
  id: number;
  url: string;
  description: string | null;
  events: string[];
  secret: string;
  active: boolean;
  recent: { total: number; failed: number };
}

export interface DeliveryItem {
  id: number;
  endpointUrl: string;
  event: string;
  state: "pending" | "sent" | "failed";
  attempts: number;
  lastStatus: number | null;
  lastError: string | null;
  createdAt: number;
}

export interface WebhookActionSet {
  save: (id: number | null, url: string, description: string, events: string[]) => Promise<WebhookActionResult>;
  toggle: (id: number, active: boolean) => Promise<WebhookActionResult>;
  rotate: (id: number) => Promise<WebhookActionResult>;
  remove: (id: number) => Promise<WebhookActionResult>;
  test: (id: number) => Promise<WebhookActionResult>;
  retry: (id: number) => Promise<WebhookActionResult>;
}

const LIVE_ACTIONS: WebhookActionSet = {
  save: saveEndpointAction,
  toggle: toggleEndpointAction,
  rotate: rotateEndpointSecretAction,
  remove: deleteEndpointAction,
  test: testEndpointAction,
  retry: retryDeliveryPanelAction,
};

export interface EventOption {
  key: string;
  label: string;
  description: string;
}

const STATE = {
  sent: { label: "ส่งสำเร็จ", tone: "green" },
  pending: { label: "รอส่ง/ลองใหม่", tone: "amber" },
  failed: { label: "ส่งไม่สำเร็จ", tone: "rose" },
} as const;

function EndpointForm({
  endpoint,
  options,
  pending,
  onSave,
  onCancel,
}: {
  endpoint: EndpointItem | null;
  options: EventOption[];
  pending: boolean;
  onSave: (url: string, description: string, events: string[]) => void;
  onCancel: () => void;
}) {
  const [url, setUrl] = useState(endpoint?.url ?? "");
  const [description, setDescription] = useState(endpoint?.description ?? "");
  const [events, setEvents] = useState<Set<string>>(new Set(endpoint?.events ?? ["deposit.paid"]));
  const toggle = (key: string) =>
    setEvents((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  return (
    <div className="space-y-4 rounded-2xl bg-black/[0.03] p-5 ring-1 ring-black/[0.06]">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className={labelCls}>URL ที่รับ webhook</label>
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://shop.example.com/hooks/pay"
            className={`${inputCls} font-mono text-xs`}
          />
        </div>
        <div>
          <label className={labelCls}>คำอธิบาย (ไม่บังคับ)</label>
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={80}
            placeholder="เช่น เว็บหลัก"
            className={inputCls}
          />
        </div>
      </div>
      <div>
        <div className="mb-2 text-xs font-medium text-black/55">เหตุการณ์ที่ต้องการรับ</div>
        <div className="grid gap-2 sm:grid-cols-2">
          {options.map((option) => (
            <label
              key={option.key}
              className="flex cursor-pointer items-start gap-2.5 rounded-xl p-2.5 text-sm ring-1 ring-black/[0.07] hover:ring-black/20"
            >
              <input
                type="checkbox"
                checked={events.has(option.key)}
                onChange={() => toggle(option.key)}
                className="mt-1"
              />
              <span>
                <span className="block font-mono text-xs">{option.key}</span>
                <span className="text-xs text-black/45">{option.description}</span>
              </span>
            </label>
          ))}
        </div>
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={() => onSave(url, description, [...events])}
          className={`${btnPrimary} h-10 w-auto px-5`}
        >
          {endpoint ? "บันทึก" : "เพิ่ม endpoint"}
        </button>
        <button type="button" onClick={onCancel} className={btnGhost}>
          ยกเลิก
        </button>
      </div>
    </div>
  );
}

export function WebhookManager({
  endpoints,
  deliveries,
  options,
  actions = LIVE_ACTIONS,
}: {
  endpoints: EndpointItem[];
  deliveries: DeliveryItem[];
  options: EventOption[];
  actions?: WebhookActionSet;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [editing, setEditing] = useState<number | "new" | null>(endpoints.length === 0 ? "new" : null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [shown, setShown] = useState<Set<number>>(new Set());

  function run(task: () => Promise<WebhookActionResult>, done?: () => void) {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const result = await task();
      if (!result.ok) return setError(result.error);
      if (result.message) setNotice(result.message);
      done?.();
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {error && <p className={errorCls}>{error}</p>}
      {notice && (
        <p className="rounded-xl bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-700 ring-1 ring-emerald-100 ring-inset">
          {notice}
        </p>
      )}

      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Endpoints</h2>
        {editing === null && (
          <button type="button" onClick={() => setEditing("new")} className={`${btnGhost} h-9 px-3 text-xs`}>
            + เพิ่ม endpoint
          </button>
        )}
      </div>

      {editing === "new" && (
        <EndpointForm
          endpoint={null}
          options={options}
          pending={pending}
          onCancel={() => setEditing(null)}
          onSave={(url, description, events) =>
            run(
              () => actions.save(null, url, description, events),
              () => setEditing(null),
            )
          }
        />
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {endpoints.map((endpoint) =>
          editing === endpoint.id ? (
            <div key={endpoint.id} className="lg:col-span-2">
              <EndpointForm
                endpoint={endpoint}
                options={options}
                pending={pending}
                onCancel={() => setEditing(null)}
                onSave={(url, description, events) =>
                  run(
                    () => actions.save(endpoint.id, url, description, events),
                    () => setEditing(null),
                  )
                }
              />
            </div>
          ) : (
            <article key={endpoint.id} className="rounded-2xl bg-white p-5 shadow-soft ring-1 ring-black/[0.06]">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate font-mono text-sm">{endpoint.url}</div>
                  {endpoint.description && <div className="mt-0.5 text-xs text-black/40">{endpoint.description}</div>}
                </div>
                <Badge tone={endpoint.active ? "green" : "slate"}>{endpoint.active ? "เปิดใช้งาน" : "ปิดอยู่"}</Badge>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {endpoint.events.map((event) => (
                  <span
                    key={event}
                    className="rounded-md bg-black/[0.05] px-2 py-0.5 font-mono text-[11px] text-black/55"
                  >
                    {event}
                  </span>
                ))}
              </div>
              <p className="mt-3 text-xs text-black/40">
                7 วันล่าสุด: ส่ง {endpoint.recent.total} ครั้ง
                {endpoint.recent.failed > 0
                  ? ` · ไม่สำเร็จ ${endpoint.recent.failed}`
                  : endpoint.recent.total > 0
                    ? " · สำเร็จทั้งหมด"
                    : ""}
              </p>

              <div className="mt-3 flex items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded-lg bg-black/[0.04] px-2.5 py-1.5 font-mono text-[11px]">
                  {shown.has(endpoint.id) ? endpoint.secret : "whsec_••••••••••••••••••••"}
                </code>
                <button
                  type="button"
                  onClick={() =>
                    setShown((current) => {
                      const next = new Set(current);
                      if (next.has(endpoint.id)) next.delete(endpoint.id);
                      else next.add(endpoint.id);
                      return next;
                    })
                  }
                  className="text-xs text-black/50 underline underline-offset-4"
                >
                  {shown.has(endpoint.id) ? "ซ่อน" : "แสดง secret"}
                </button>
              </div>

              <div className="mt-4 flex flex-wrap gap-2 border-t border-black/[0.06] pt-4">
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => run(() => actions.test(endpoint.id))}
                  className={`${btnGhost} h-9 px-3 text-xs`}
                >
                  ทดสอบส่ง
                </button>
                <button
                  type="button"
                  onClick={() => setEditing(endpoint.id)}
                  className={`${btnGhost} h-9 px-3 text-xs`}
                >
                  แก้ไข
                </button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => run(() => actions.toggle(endpoint.id, !endpoint.active))}
                  className={`${btnGhost} h-9 px-3 text-xs`}
                >
                  {endpoint.active ? "ปิด" : "เปิด"}
                </button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={async () => {
                    const sure = await confirmDialog({
                      title: "สร้าง secret ใหม่?",
                      message: "secret เดิมจะใช้ตรวจลายเซ็นไม่ได้ทันที ต้องอัปเดตฝั่งเว็บของคุณให้ตรงกัน",
                      confirmLabel: "สร้างใหม่",
                      tone: "danger",
                    });
                    if (sure) run(() => actions.rotate(endpoint.id));
                  }}
                  className="h-9 rounded-xl px-3 text-xs text-black/45 hover:text-ink"
                >
                  สร้าง secret ใหม่
                </button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={async () => {
                    const sure = await confirmDialog({
                      title: "ลบ endpoint นี้?",
                      message: "ระบบจะไม่ส่ง webhook ไปที่ URL นี้อีก ประวัติการส่งเดิมยังเก็บไว้",
                      confirmLabel: "ลบ endpoint",
                      tone: "danger",
                    });
                    if (sure) run(() => actions.remove(endpoint.id));
                  }}
                  className="h-9 rounded-xl px-3 text-xs text-black/40 hover:text-rose-400"
                >
                  ลบ
                </button>
              </div>
            </article>
          ),
        )}
      </div>

      <Card title="ประวัติการส่ง (30 รายการล่าสุด)">
        {deliveries.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-black/40">ยังไม่มีการส่ง ลองกด “ทดสอบส่ง” ที่ endpoint</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm max-sm:whitespace-normal sm:whitespace-nowrap">
              <thead>
                <tr className="border-b border-black/[0.06] text-xs text-black/45">
                  <th className="px-5 py-3 font-medium">เหตุการณ์</th>
                  <th className="max-sm:hidden px-3 py-3 font-medium">ปลายทาง</th>
                  <th className="px-3 py-3 font-medium">สถานะ</th>
                  <th className="max-sm:hidden px-3 py-3 font-medium">ตอบกลับ</th>
                  <th className="max-sm:hidden px-3 py-3 font-medium">เวลา</th>
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05]">
                {deliveries.map((delivery) => (
                  <tr key={delivery.id}>
                    <td className="px-5 py-3 font-mono text-xs">{delivery.event}</td>
                    <td className="max-sm:hidden max-w-[240px] truncate px-3 py-3 font-mono text-[11px] text-black/50">
                      {delivery.endpointUrl}
                    </td>
                    <td className="px-3 py-3">
                      <Badge tone={STATE[delivery.state].tone}>{STATE[delivery.state].label}</Badge>
                    </td>
                    <td className="max-sm:hidden px-3 py-3 text-xs text-black/50">
                      {delivery.lastStatus ? `HTTP ${delivery.lastStatus}` : (delivery.lastError ?? "—")} ·{" "}
                      {delivery.attempts} ครั้ง
                    </td>
                    <td className="max-sm:hidden px-3 py-3 text-xs text-black/50">
                      {formatDateTime(delivery.createdAt)}
                    </td>
                    <td className="px-5 py-3 text-right">
                      {delivery.state !== "sent" && (
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => run(() => actions.retry(delivery.id))}
                          className="text-xs text-black/55 underline underline-offset-4 hover:text-ink"
                        >
                          ส่งซ้ำ
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
