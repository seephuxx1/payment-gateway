import { DAY_MS, LINE_EXPIRY_WARNING_DAYS } from "@/config/constants";
import { requireMerchant } from "@/features/auth/services/merchant-session.service";
import { PasswordForm, ShopNameForm } from "@/features/merchants/components/shop-account-forms";
import { PollerStaleWarning } from "@/features/line/components/poller-stale-warning";
import { LineForm } from "@/features/line/components/line-form";
import { getLineSession, getLineStatus, tokenExpiry } from "@/features/line";
import { Badge, Card, PageTitle } from "@/shared/ui/panel";
import { getReceiver } from "../services/receiver.service";
import { LineChatGuide, ReceiverBankProvider } from "./receiver-bank-context";
import { ReceiverForm } from "./receiver-form";

function daysUntil(t: number): number {
  return Math.floor((t - Date.now()) / DAY_MS);
}

export async function SettingsView() {
  const merchant = await requireMerchant();
  const [receiver, lineSession, lineStatus] = await Promise.all([
    getReceiver(merchant.id),
    getLineSession(merchant.id),
    getLineStatus(merchant.id),
  ]);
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
      <PageTitle title="ตั้งค่า" subtitle="บัญชีที่ลูกค้าของร้านจะโอนเงินเข้า การเชื่อมต่อ LINE และข้อมูลร้านของคุณ" />

      <PollerStaleWarning merchantId={merchant.id} />
      <ReceiverBankProvider initialBank={receiver?.bank ?? ""}>
        <div className="grid max-w-5xl gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-6">
            <Card title="บัญชีผู้รับเงินของร้าน">
              <ReceiverForm defaults={receiver} />
            </Card>
            <Card title="ข้อมูลร้านค้า">
              <ShopNameForm name={merchant.name} slug={merchant.slug} email={merchant.email} />
            </Card>
            <Card title="เปลี่ยนรหัสผ่าน">
              <PasswordForm />
            </Card>
          </div>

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
                    {lineStatus.startedAt ? ` · ตัวอ่านเริ่มทำงาน ${fmt(lineStatus.startedAt)}` : ""}
                  </p>
                )}

                <ol className="list-decimal space-y-1 pl-5 text-xs text-black/45">
                  <li>เปิด LINE (Chrome extension) แล้วกด F12 เปิดแท็บ Network</li>
                  <LineChatGuide />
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
                  แนบ <code className="font-mono">Authorization: Bearer &lt;API key&gt;</code> และ header{" "}
                  <code className="font-mono">x-signature</code> (HMAC-SHA256 ของ body ด้วย Webhook secret ในหน้า API Key)
                  ระบบเทียบเลขบัญชีในข้อความกับบัญชีรับเงินของร้าน ข้อความที่ปลายทางไม่ตรงจะถูกข้าม
                </p>
              </div>
            </Card>
          </div>
        </div>
      </ReceiverBankProvider>
    </>
  );
}
