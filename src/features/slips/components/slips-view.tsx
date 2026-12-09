import { requireAccess } from "@/features/auth/services/merchant-session.service";
import { BANKS } from "@/features/banks";
import { listReceivers } from "@/features/receivers/services/receiver.service";
import { PageTitle } from "@/shared/ui/panel";
import { nowMs } from "@/shared/utils/clock";
import { formatBaht, formatDateTime } from "@/shared/utils/money";
import { listRecentSlips } from "../services/slip.service";
import { SlipStudio } from "./slip-studio";

export async function SlipsView() {
  const access = await requireAccess("payments.read");
  const [recents, receivers] = await Promise.all([
    listRecentSlips(access.merchant.id),
    listReceivers(access.merchant.id),
  ]);
  const primary = receivers.find((receiver) => receiver.isPrimary) ?? receivers[0];

  return (
    <>
      <PageTitle
        title="สลิปการชำระเงิน"
        subtitle="ดูตัวอย่างหน้าตาสลิปของร้าน ใช้ได้ทั้งโหมดอัตโนมัติและสร้างเอง สลิปจริงของแต่ละรายการอยู่ที่หน้ารายละเอียดธุรกรรม"
      />
      {access.merchant.slip_mode === "off" && (
        <p className="mb-6 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-600/20 ring-inset">
          ตอนนี้ร้านตั้งเป็น “ไม่ต้องสร้างสลิป” ลูกค้าจะไม่เห็นสลิป เปลี่ยนได้ที่หน้าตั้งค่า
        </p>
      )}
      <SlipStudio
        shopName={access.merchant.name}
        banks={BANKS.filter((bank) => bank.code !== "OTHER").map((bank) => ({ code: bank.code, name: bank.name }))}
        recents={recents.map((item) => ({
          id: item.id,
          slip: item.slip,
          label: `${item.slip.reference} · ${item.slip.from.name} · ฿${formatBaht(item.slip.amountSatang)} · ${formatDateTime(item.slip.paidAt)}`,
        }))}
        initialNow={nowMs()}
        defaultTo={{
          name: primary?.accountName ?? access.merchant.name,
          bank: primary?.bank ?? "KBANK",
          accountNo: primary?.accountNo ?? "",
        }}
      />
    </>
  );
}
