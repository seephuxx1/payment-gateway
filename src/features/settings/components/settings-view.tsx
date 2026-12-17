import { headers } from "next/headers";
import { requireAccess } from "@/features/auth/services/merchant-session.service";
import { clientIp } from "@/shared/security/client-ip";
import { AdminIpForm, TwoFactorCard } from "@/features/settings/components/security-forms";
import {
  DepositLimitsForm,
  PasswordForm,
  ShopNameForm,
  WithdrawSettingsForm,
} from "@/features/settings/components/shop-account-forms";
import { Card, PageTitle } from "@/shared/ui/panel";

export async function SettingsView() {
  const access = await requireAccess();
  const { merchant } = access;

  return (
    <>
      <PageTitle title="ตั้งค่า" subtitle="ข้อมูลร้านและบัญชีผู้ใช้ของคุณ" />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="ข้อมูลร้านค้า">
          {access.can("settings.manage") ? (
            <ShopNameForm name={merchant.name} slug={merchant.slug} email={merchant.email} />
          ) : (
            <dl className="divide-y divide-black/[0.05] px-5 py-2 text-sm">
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-black/45">ชื่อร้าน</dt>
                <dd className="font-medium">{merchant.name}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-black/45">ลิงก์ร้าน</dt>
                <dd className="font-mono text-xs">/s/{merchant.slug}</dd>
              </div>
            </dl>
          )}
        </Card>

        <Card title="บัญชีของฉัน">
          <dl className="divide-y divide-black/[0.05] px-5 pt-2 pb-1 text-sm">
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-black/45">ชื่อ</dt>
              <dd className="font-medium">{access.member.name}</dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-black/45">อีเมล</dt>
              <dd className="truncate font-medium">{access.member.email}</dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-black/45">บทบาท</dt>
              <dd className="font-medium">{access.roleName}</dd>
            </div>
          </dl>
          <PasswordForm />
        </Card>

        <Card title="ยืนยันตัวตน 2 ขั้น (2FA)">
          <TwoFactorCard
            enabled={Boolean(access.member.totp_enabled_at)}
            enabledAt={access.member.totp_enabled_at}
            recoveryLeft={access.member.recovery_hashes?.length ?? 0}
          />
        </Card>

        {access.can("settings.manage") && (
          <Card title="จำกัดไอพีเข้าหลังบ้าน">
            <AdminIpForm rules={merchant.admin_allowed_ips ?? []} currentIp={clientIp(await headers())} />
          </Card>
        )}

        {access.can("settings.manage") && (
          <Card title="วงเงินฝากต่อรายการ">
            <DepositLimitsForm min={merchant.min_deposit_satang} max={merchant.max_deposit_satang} />
          </Card>
        )}

        {access.can("settings.manage") && (
          <Card title="การถอนเครดิตของลูกค้า" className="lg:col-span-2">
            <WithdrawSettingsForm
              enabled={merchant.withdraw_enabled}
              feeBps={merchant.withdraw_fee_bps}
              feeFixedSatang={merchant.withdraw_fee_fixed_satang}
              min={merchant.min_withdraw_satang}
              max={merchant.max_withdraw_satang}
            />
          </Card>
        )}

        <Card title="ส่งข้อความธนาคารเอง (วิธีสำรอง)" className="lg:col-span-2">
          <div className="space-y-3 px-5 py-4 text-sm text-black/60">
            <code className="block rounded-lg bg-black/[0.04] px-3 py-2 font-mono text-xs text-ink">
              POST /api/webhooks/bank
            </code>
            <p className="text-xs leading-relaxed text-black/45">
              แนบ <code className="font-mono">Authorization: Bearer &lt;API key&gt;</code> (สิทธิ์ bank:ingest) และ header{" "}
              <code className="font-mono">x-signature</code> (HMAC-SHA256 ของ body ด้วย Webhook secret ในหน้า API Key)
              body เป็น JSON <code className="font-mono">eventId</code>, <code className="font-mono">text</code>, และถ้ามี{" "}
              <code className="font-mono">sender</code>, <code className="font-mono">recipient</code>,{" "}
              <code className="font-mono">receiverId</code> ระบบหาบัญชีรับเงินจากเลขท้ายในข้อความ
            </p>
          </div>
        </Card>
      </div>
    </>
  );
}
