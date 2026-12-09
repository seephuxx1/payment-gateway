import Link from "next/link";
import { Suspense } from "react";
import { shopRoutes } from "@/config/constants";
import { RegisterForm } from "@/features/auth/components/register-form";
import { requireActiveShop } from "@/features/merchants";
import { CustomerPortalShell } from "@/features/auth/components/customer-portal-shell";

type ShopParams = { params: Promise<{ slug: string }> };

export default function RegisterPage({ params }: ShopParams) {
  return (
    <Suspense>
      <RegisterContent params={params} />
    </Suspense>
  );
}

async function RegisterContent({ params }: ShopParams) {
  const shop = await requireActiveShop((await params).slug);
  return (
    <CustomerPortalShell shop={shop}>
      <div className="rise w-full max-w-lg">
        <div className="mb-8 text-center">
          <h1 className="text-[28px] font-semibold tracking-tight">สร้างบัญชีใหม่</h1>
          <p className="mt-2 text-sm text-black/50">กรอกข้อมูลและบัญชีธนาคารของคุณ เพื่อเริ่มฝากเงิน</p>
        </div>
        <div className="rounded-3xl bg-white p-7 shadow-lift ring-1 ring-black/[0.06]">
          <RegisterForm slug={shop.slug} />
        </div>
        <p className="mt-6 text-center text-sm text-black/50">
          มีบัญชีอยู่แล้ว?{" "}
          <Link
            href={shopRoutes(shop.slug).login}
            className="font-medium text-ink underline decoration-black/20 underline-offset-4 hover:decoration-ink"
          >
            เข้าสู่ระบบ
          </Link>
        </p>
      </div>
    </CustomerPortalShell>
  );
}
