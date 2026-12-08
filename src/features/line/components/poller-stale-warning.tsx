import { evaluatePollerHealth } from "../services/poller-health.service";
import { getLineSession, getLineStatus } from "../services/line-session.service";

const NEXT_STEPS = "ปิด npm run dev ทุกหน้าต่างเทอร์มินัล (Ctrl+C) แล้วรันใหม่ ถ้าเห็น Port 3000 is in use แปลว่าตัวเก่ายังไม่ปิด";

export async function PollerStaleWarning({ merchantId }: { merchantId: number }) {
  const [session, status] = await Promise.all([getLineSession(merchantId), getLineStatus(merchantId)]);
  if (!session || !status) return null;

  const health = evaluatePollerHealth(status);

  if (health.kind === "stale_build") {
    return (
      <div className="mb-6 rounded-2xl bg-rose-50 px-5 py-3 text-sm text-rose-900 ring-1 ring-rose-200/70">
        ตัวอ่านเงินเข้ากำลังทำงานด้วยโค้ดรุ่นเก่า (รุ่น {health.reportedBuild ?? "ไม่ระบุ"}) {NEXT_STEPS}
      </div>
    );
  }

  if (health.kind === "silent") {
    const minutes = Math.max(1, Math.round(health.silentForMs / 60_000));
    return (
      <div className="mb-6 rounded-2xl bg-amber-50 px-5 py-3 text-sm text-amber-900 ring-1 ring-amber-200/70">
        ตัวอ่านเงินเข้าไม่ได้ตรวจมาแล้วประมาณ {minutes} นาที เงินที่เข้ามาช่วงนี้จะยังไม่ถูกเติมให้ ตรวจว่าเซิร์ฟเวอร์รันอยู่ ไม่ได้ตั้ง{" "}
        <code>LINE_POLLER=off</code> และ {NEXT_STEPS}
      </div>
    );
  }

  return null;
}
