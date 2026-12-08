import { requireAccess } from "@/features/auth/services/merchant-session.service";
import { getMoneyCheck } from "@/features/line";
import { PollerStaleWarning } from "@/features/line/components/poller-stale-warning";
import { PageTitle } from "@/shared/ui/panel";
import { listReceivers } from "../services/receiver.service";
import { AddReceiver, ReceiverCard } from "./receiver-card";

export async function AccountsView() {
  const access = await requireAccess("settings.manage");
  const [receivers, moneyCheck] = await Promise.all([
    listReceivers(access.merchant.id),
    getMoneyCheck(access.merchant.id),
  ]);
  const checks = new Map(moneyCheck.accounts.map((account) => [account.receiverId, account.check]));

  return (
    <>
      <PageTitle
        title="บัญชีรับเงิน"
        subtitle="บัญชีที่ลูกค้าของร้านจะโอนเงินเข้า แต่ละบัญชีเชื่อมต่อ Payment ของตัวเองเพื่อให้ระบบตรวจเงินเข้าอัตโนมัติ"
      />
      <PollerStaleWarning merchantId={access.merchant.id} />
      <div className="grid max-w-5xl gap-4 lg:grid-cols-2">
        {receivers.map((receiver) => (
          <ReceiverCard key={receiver.id} receiver={receiver} check={checks.get(receiver.id)!} canEdit />
        ))}
        <AddReceiver first={receivers.length === 0} />
      </div>
      <p className="mt-6 max-w-5xl text-xs leading-relaxed text-black/40">
        บัญชีหนึ่งใช้ได้ร้านเดียวทั้งระบบ ลูกค้าจะเลือกบัญชีที่จะโอนเข้าได้ถ้ามีมากกว่า 1 บัญชีที่เปิดใช้งาน ถ้าส่งข้อความธนาคารเข้า webhook เอง
        ระบบหาบัญชีจากเลขท้ายในข้อความ (ถ้ากำกวม ให้ส่ง <code>receiverId</code> มาด้วย)
      </p>
    </>
  );
}
