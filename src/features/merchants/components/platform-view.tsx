import { bankName } from "@/features/banks";
import { requirePlatformAdmin } from "@/features/auth/services/platform-session.service";
import { Badge } from "@/shared/ui/panel";
import { formatBaht, formatDateTime } from "@/shared/utils/money";
import { setMerchantStatusAction } from "../actions/platform.actions";
import { listMerchantSummaries } from "../services/merchant.service";

const LINE_TONE = { ok: "green", auth_error: "rose", error: "amber" } as const;
const LINE_LABEL = { ok: "LINE ปกติ", auth_error: "LINE หมดอายุ", error: "LINE ผิดพลาด" } as const;

export async function PlatformView() {
  await requirePlatformAdmin();
  const merchants = await listMerchantSummaries();
  const totalPaid = merchants.reduce((sum, merchant) => sum + merchant.paid_sum, 0);

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-10">
      <header className="mb-8">
        <h1 className="text-[26px] font-semibold tracking-tight">ร้านค้าทั้งหมด</h1>
        <p className="mt-1.5 text-sm text-black/50">
          {merchants.length} ร้าน · ยอดรับรวม ฿{formatBaht(totalPaid)}
        </p>
      </header>

      <div className="overflow-x-auto rounded-2xl bg-white shadow-soft ring-1 ring-black/[0.06]">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead className="border-b border-black/[0.06] text-xs text-black/40">
            <tr>
              <th className="px-5 py-3 font-medium">ร้าน</th>
              <th className="px-3 py-3 font-medium">บัญชีรับเงิน</th>
              <th className="px-3 py-3 text-right font-medium">ลูกค้า</th>
              <th className="px-3 py-3 text-right font-medium">ยอดรับ</th>
              <th className="px-3 py-3 font-medium">LINE</th>
              <th className="px-3 py-3 font-medium">สถานะ</th>
              <th className="px-5 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-black/[0.05]">
            {merchants.map((merchant) => (
              <tr key={merchant.id}>
                <td className="px-5 py-3.5">
                  <div className="font-medium">{merchant.name}</div>
                  <div className="text-xs text-black/40">
                    {merchant.email} · สมัคร {formatDateTime(merchant.created_at)}
                  </div>
                </td>
                <td className="px-3 py-3.5 text-black/60">
                  {merchant.receiver_bank ? (
                    <>
                      {bankName(merchant.receiver_bank)}
                      <div className="font-mono text-xs text-black/40">{merchant.receiver_account_no}</div>
                    </>
                  ) : (
                    <span className="text-black/30">ยังไม่ตั้ง</span>
                  )}
                </td>
                <td className="num px-3 py-3.5 text-right">{merchant.customers}</td>
                <td className="num px-3 py-3.5 text-right">
                  ฿{formatBaht(merchant.paid_sum)}
                  <div className="text-xs text-black/40">{merchant.paid_count} รายการ</div>
                </td>
                <td className="px-3 py-3.5">
                  {merchant.line_state ? (
                    <Badge tone={LINE_TONE[merchant.line_state as keyof typeof LINE_TONE] ?? "slate"}>
                      {LINE_LABEL[merchant.line_state as keyof typeof LINE_LABEL] ?? merchant.line_state}
                    </Badge>
                  ) : (
                    <Badge tone="slate">ไม่ได้เชื่อม</Badge>
                  )}
                </td>
                <td className="px-3 py-3.5">
                  <Badge tone={merchant.status === "active" ? "green" : "rose"}>
                    {merchant.status === "active" ? "ใช้งาน" : "ระงับ"}
                  </Badge>
                </td>
                <td className="px-5 py-3.5 text-right">
                  <form action={setMerchantStatusAction}>
                    <input type="hidden" name="id" value={merchant.id} />
                    <input type="hidden" name="status" value={merchant.status === "active" ? "suspended" : "active"} />
                    <button
                      type="submit"
                      className="rounded-xl px-3 py-1.5 text-xs text-black/55 transition hover:bg-black/[0.05] hover:text-ink"
                    >
                      {merchant.status === "active" ? "ระงับ" : "เปิดใช้งาน"}
                    </button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
