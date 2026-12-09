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
        subtitle="ออกแบบและดูตัวอย่างสลิปของร้าน กรอกข้อมูลการโอนแล้วดูผลทันที พิมพ์หรือบันทึกเป็น PDF ได้"
      />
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
