import { LINE_POLLER_BUILD } from "@/config/constants";
import { getLineSession, getLineStatus } from "../services/line-session.service";

export async function PollerStaleWarning() {
  const [session, status] = await Promise.all([getLineSession(), getLineStatus()]);
  if (!session || !status || status.build === LINE_POLLER_BUILD) return null;

  return (
    <div className="mb-6 rounded-2xl bg-rose-50 px-5 py-3 text-sm text-rose-900 ring-1 ring-rose-200/70">
      ตัวอ่านเงินเข้าจาก LINE ยังรันโค้ดรุ่นเก่า จึงยังไม่เติมเครดิตตามระบบใหม่ ให้หยุด <code>npm run dev</code> (Ctrl+C)
      ให้หมดทุกหน้าต่างเทอร์มินัล แล้วรันใหม่ ถ้าขึ้นว่า Port 3000 is in use แปลว่าตัวเก่ายังไม่ปิด
    </div>
  );
}
