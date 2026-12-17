"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { btnGhost, errorCls, inputCls, labelCls, noticeCls } from "@/shared/ui/styles";
import { sendSampleEventAction } from "../actions/sandbox.actions";

export function SampleEvents({
  endpoints,
  events,
}: {
  endpoints: { id: number; url: string }[];
  events: { key: string; label: string }[];
}) {
  const router = useRouter();
  const [endpointId, setEndpointId] = useState(endpoints[0]?.id ?? 0);
  const [event, setEvent] = useState(events[0]?.key ?? "");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (endpoints.length === 0) {
    return <p className="text-sm text-black/45">เพิ่ม endpoint ด้านบนก่อน แล้วจะส่งเหตุการณ์ตัวอย่างไปทดสอบได้ที่นี่</p>;
  }

  function send() {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const result = await sendSampleEventAction(endpointId, event);
      if (!result.ok) setError(result.error);
      else setNotice(result.message ?? "ส่งแล้ว");
      router.refresh();
    });
  }

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <div>
          <label className={labelCls}>ส่งไปที่</label>
          <select value={endpointId} onChange={(e) => setEndpointId(Number(e.target.value))} className={inputCls}>
            {endpoints.map((endpoint) => (
              <option key={endpoint.id} value={endpoint.id}>
                {endpoint.url}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls}>เหตุการณ์</label>
          <select value={event} onChange={(e) => setEvent(e.target.value)} className={inputCls}>
            {events.map((item) => (
              <option key={item.key} value={item.key}>
                {item.key} · {item.label}
              </option>
            ))}
          </select>
        </div>
        <button type="button" disabled={pending} onClick={send} className={`${btnGhost} h-11`}>
          {pending ? "กำลังส่ง…" : "ส่งตัวอย่าง"}
        </button>
      </div>
      {error && <p className={errorCls}>{error}</p>}
      {notice && <p className={noticeCls}>{notice}</p>}
    </div>
  );
}
