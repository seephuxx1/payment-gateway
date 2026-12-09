import { nowMs } from "@/shared/utils/clock";
import { formatDateTime } from "@/shared/utils/money";
import { getPollerInfo, startLinePoller } from "../services/line-poller.service";
import { listMerchantConnections } from "../services/line-session.service";
import { evaluatePollerHealth } from "../services/poller-health.service";

function Diagnostics({ message, now }: { message?: string; now: number }) {
  const info = getPollerInfo();
  const rows: [string, string][] = [
    [
      "ตัวอ่านบนเซิร์ฟเวอร์นี้",
      info.startedAt
        ? `ทำงานอยู่ (เริ่ม ${formatDateTime(info.startedAt)})`
        : `ยังไม่ได้เริ่ม${info.disabledReason ? ` — ${info.disabledReason}` : ""}`,
    ],
    ["รอบตรวจล่าสุดของตัวอ่าน", info.tickAt ? `${Math.max(0, Math.round((now - info.tickAt) / 1000))} วินาทีที่แล้ว` : "—"],
    ["ข้อผิดพลาดล่าสุด", info.lastError ? `${info.lastError} (${formatDateTime(info.lastErrorAt ?? now)})` : "ไม่มี"],
    ["สถานะที่บันทึกไว้", message ?? "—"],
    ["เวลาเซิร์ฟเวอร์", formatDateTime(now)],
  ];
  return (
    <details className="mt-2 text-xs">
      <summary className="cursor-pointer opacity-70">รายละเอียดสำหรับผู้ดูแลระบบ</summary>
      <dl className="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-[auto_1fr]">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="opacity-60">{label}</dt>
            <dd className="break-words">{value}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

export async function PollerStaleWarning({ merchantId }: { merchantId: number }) {
  // Starts the poller if this server process has not done so yet (it does nothing when already running).
  startLinePoller();

  const connections = await listMerchantConnections(merchantId);
  const now = nowMs();
  const healths = connections.map((connection) => ({
    health: evaluatePollerHealth(connection.status, now),
    message: connection.status.message,
  }));

  const stale = healths.find((item) => item.health.kind === "stale_build");
  if (stale && stale.health.kind === "stale_build") {
    return (
      <div className="mb-6 rounded-2xl bg-rose-50 px-5 py-3 text-sm text-rose-900 ring-1 ring-rose-200/70">
        ตัวอ่านเงินเข้ายังทำงานด้วยโค้ดรุ่นเก่า (รุ่น {stale.health.reportedBuild ?? "ไม่ระบุ"}) กรุณาแจ้งผู้ดูแลระบบให้รีสตาร์ทเซิร์ฟเวอร์
        <Diagnostics message={stale.message} now={now} />
      </div>
    );
  }

  const silent = healths.find((item) => item.health.kind === "silent");
  if (silent && silent.health.kind === "silent") {
    const minutes = Math.max(1, Math.round(silent.health.silentForMs / 60_000));
    return (
      <div className="mb-6 rounded-2xl bg-amber-50 px-5 py-3 text-sm text-amber-900 ring-1 ring-amber-200/70">
        ตัวอ่านเงินเข้าไม่ได้ตรวจมาแล้วประมาณ {minutes} นาที เงินที่เข้ามาช่วงนี้จะยังไม่ถูกเติมให้ กรุณาแจ้งผู้ดูแลระบบ
        <Diagnostics message={silent.message} now={now} />
      </div>
    );
  }
  return null;
}
