import { DAY_MS, LINE_EXPIRY_WARNING_DAYS, SENDER_MATCH_BANKS } from "@/config/constants";
import { requireAdmin } from "@/features/auth/services/admin-session.service";
import { LineForm } from "@/features/line/components/line-form";
import { getLineSession, getLineStatus, tokenExpiry } from "@/features/line";
import { Badge, Card, PageTitle } from "@/shared/ui/panel";
import { getReceiver } from "../services/receiver.service";
import { ReceiverForm } from "./receiver-form";

function daysUntil(t: number): number {
  return Math.floor((t - Date.now()) / DAY_MS);
}

export async function SettingsView() {
  await requireAdmin();
  const [receiver, lineSession, lineStatus] = await Promise.all([getReceiver(), getLineSession(), getLineStatus()]);
  const expiresAt = lineSession ? tokenExpiry(lineSession.accessToken) : null;
  const daysLeft = expiresAt ? daysUntil(expiresAt) : null;
  const fmt = (t: number) =>
    new Date(t).toLocaleString("th-TH", {
      timeZone: "Asia/Bangkok",
      dateStyle: "medium",
      timeStyle: "short",
    });

  return (
    <>
      <PageTitle title="ตั้งค่า" subtitle="บัญชีที่ลูกค้าจะโอนเงินเข้า — แสดงให้ลูกค้าเห็นตอนกดฝากเงิน" />

      <div className="grid max-w-5xl gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card title="บัญชีผู้รับเงินของเจ้าของร้าน">
          <ReceiverForm defaults={receiver} />
          <p className="border-t border-black/[0.06] px-5 py-3 text-xs leading-relaxed text-black/50">
            {receiver && SENDER_MATCH_BANKS.includes(receiver.bank)
              ? "โหมดจับคู่ด้วยชื่อผู้โอน: ลูกค้าโอนยอดกลมได้ ระบบตรวจชื่อ ธนาคาร และเลขท้ายบัญชีผู้โอนจากข้อความเงินเข้า"
              : "โหมดจับคู่ด้วยยอดเศษสตางค์: ลูกค้าต้องโอนตรงทุกสตางค์ (ธนาคารที่แจ้งชื่อผู้โอนในข้อความเงินเข้าใช้โหมดจับคู่ด้วยชื่อได้ ปัจจุบันรองรับกรุงไทยและไทยพาณิชย์)"}
          </p>
        </Card>

        <div className="space-y-6">
          <Card title="เชื่อมต่อ LINE (อ่านเงินเข้าอัตโนมัติ)">
            <div className="space-y-4 px-5 py-4 text-sm text-black/60">
              <div className="flex flex-wrap items-center gap-2">
                {!lineSession ? (
                  <Badge tone="slate">ยังไม่ได้เชื่อมต่อ</Badge>
                ) : lineStatus?.state === "ok" && (daysLeft === null || daysLeft >= 1) ? (
                  <Badge tone="green">ทำงานปกติ</Badge>
                ) : lineStatus?.state === "ok" ? (
                  <Badge tone="amber">ใกล้หมดอายุ</Badge>
                ) : (
                  <Badge tone="rose">ต้องวาง cURL ใหม่</Badge>
                )}
                {expiresAt && <span className="text-xs text-black/45">หมดอายุ {fmt(expiresAt)}</span>}
              </div>
              {lineStatus?.message && lineStatus.state !== "ok" && (
                <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 ring-1 ring-inset ring-rose-100">
                  {lineStatus.message}
                </p>
              )}
              {lineSession &&
                daysLeft !== null &&
                daysLeft < LINE_EXPIRY_WARNING_DAYS &&
                lineStatus?.state === "ok" && (
                  <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700 ring-1 ring-inset ring-amber-100">
                    token จะหมดอายุภายใน {daysLeft < 1 ? "1 วัน" : `${daysLeft} วัน`} — วาง cURL ใหม่ก่อนหมดอายุ
                  </p>
                )}
              {lineStatus && lineStatus.lastPollAt > 0 && (
                <p className="text-xs text-black/45">
                  ตรวจล่าสุด {fmt(lineStatus.lastPollAt)}
                  {lineStatus.lastDepositAt ? ` · เงินเข้าล่าสุด ${fmt(lineStatus.lastDepositAt)}` : ""}
                </p>
              )}

              <ol className="list-decimal space-y-1 pl-5 text-xs text-black/45">
                <li>เปิด LINE (Chrome extension) แล้วกด F12 เปิดแท็บ Network</li>
                <li>
                  คลิกแชต <b>KBank Live</b> พิมพ์ค้นหา <code>getRecentMessagesV2</code>
                </li>
                <li>
                  คลิกขวาที่ request → Copy → <b>Copy as cURL (bash)</b>
                </li>
                <li>วางในช่องด้านล่างแล้วกดเชื่อมต่อ (ทำซ้ำทุก ~7 วัน)</li>
              </ol>

              <LineForm connected={Boolean(lineSession)} />
            </div>
          </Card>

          <Card title="วิธีอื่น: ส่งข้อความเข้า webhook">
            <div className="space-y-3 px-5 py-4 text-sm text-black/60">
              <code className="block rounded-lg bg-black/[0.04] px-3 py-2 font-mono text-xs text-ink">
                POST /api/webhooks/bank
              </code>
              <p className="text-xs text-black/45">
                แนบ header <code className="font-mono">x-signature</code> (HMAC-SHA256 ของ body ด้วย{" "}
                <code className="font-mono">BANK_WEBHOOK_SECRET</code>) ระบบเทียบเลขบัญชีในข้อความกับบัญชีด้านซ้าย
                ข้อความที่ปลายทางไม่ตรงจะถูกข้าม
              </p>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
