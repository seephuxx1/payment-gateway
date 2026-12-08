import { requireAccess } from "@/features/auth/services/merchant-session.service";
import { PageTitle } from "@/shared/ui/panel";
import { listReviewItems } from "../services/review.service";
import { ReviewCard } from "./review-card";

const REASON: Record<string, string> = {
  no_pending_deposit: "ไม่มีรายการรอชำระยอดนี้",
  sender_mismatch: "ผู้โอนไม่ตรงกับลูกค้า",
  ambiguous_sender: "ผู้โอนตรงกับลูกค้าหลายคน",
  sender_unknown: "ไม่พบลูกค้าที่ตรงกับผู้โอน",
};

export async function ReviewView() {
  const access = await requireAccess("review.manage");
  const items = await listReviewItems(access.merchant.id);

  return (
    <>
      <PageTitle
        title="คิวตรวจสอบเงินเข้า"
        subtitle="เงินที่เข้าบัญชีแล้วแต่ระบบจับคู่กับลูกค้าไม่ได้ เลือกลูกค้าเพื่อเติมเงินให้ หรือปัดทิ้งถ้าไม่ใช่เงินของลูกค้า"
      />
      {items.length === 0 ? (
        <div className="max-w-xl rounded-2xl bg-white px-6 py-16 text-center shadow-soft ring-1 ring-black/[0.06]">
          <div className="text-base font-semibold">ไม่มีรายการค้าง</div>
          <p className="mt-1 text-sm text-black/45">เงินเข้าทุกรายการถูกจับคู่เรียบร้อยแล้ว</p>
        </div>
      ) : (
        <div className="grid max-w-5xl gap-4 lg:grid-cols-2">
          {items.map((item) => (
            <ReviewCard
              key={item.id}
              canManage
              item={{
                id: item.id,
                amountSatang: item.amount_satang,
                receivedAt: item.received_at,
                rawText: item.raw_text,
                reason: REASON[item.note ?? ""] ?? "จับคู่ไม่ได้",
                receiverLabel: item.receiver_label,
                suggestions: item.suggestions.map((user) => ({
                  id: user.id,
                  name: `${user.first_name} ${user.last_name}`,
                  username: user.username,
                  bank: user.bank,
                  accountTail: user.account_no.slice(-4),
                })),
              }}
            />
          ))}
        </div>
      )}
    </>
  );
}
