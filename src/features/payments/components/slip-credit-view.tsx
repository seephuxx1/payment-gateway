import Link from "next/link";
import { ROUTES } from "@/config/constants";
import { requireAccess } from "@/features/auth/services/merchant-session.service";
import { getUser } from "@/features/users";
import { Icon } from "@/shared/ui/icons";
import { PageTitle } from "@/shared/ui/panel";
import type { CustomerHit } from "../actions/slip-credit.actions";
import { SlipCreditForm } from "./slip-credit-form";

export async function SlipCreditView({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const access = await requireAccess("payments.manage");
  const raw = (await searchParams).user;
  const id = Number(Array.isArray(raw) ? raw[0] : raw);
  const user = Number.isInteger(id) && id > 0 ? await getUser(access.merchant.id, id) : undefined;
  const initial: CustomerHit | null = user
    ? {
        id: user.id,
        name: `${user.first_name} ${user.last_name}`,
        username: user.username,
        bank: user.bank,
        accountTail: user.account_no.slice(-4),
        balanceSatang: user.balance_satang,
      }
    : null;

  return (
    <>
      <Link
        href={ROUTES.adminPayments}
        className="mb-5 inline-flex items-center gap-1 text-sm text-black/50 transition hover:text-ink"
      >
        <Icon name="chevronLeft" className="h-4 w-4" />
        ธุรกรรมทั้งหมด
      </Link>
      <PageTitle
        title="เติมเครดิตจากสลิป"
        subtitle="ลูกค้าโอนจากบัญชีอื่นแล้วส่งสลิปมาทาง LINE: เลือกลูกค้า แนบสลิป กรอกยอดตามสลิป ระบบจะเติมเครดิตและเก็บสลิปไว้เป็นหลักฐาน"
      />
      <SlipCreditForm initialCustomer={initial} />
    </>
  );
}
