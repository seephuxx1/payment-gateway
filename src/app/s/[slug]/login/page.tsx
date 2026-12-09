import Link from "next/link";
import { Suspense } from "react";
import { shopRoutes } from "@/config/constants";
import { CustomerLoginForm } from "@/features/auth/components/customer-login-form";
import { requireActiveShop } from "@/features/merchants";
import { CustomerPortalShell } from "@/features/auth/components/customer-portal-shell";

type ShopParams = { params: Promise<{ slug: string }> };

export default function CustomerLoginPage({ params }: ShopParams) {
  return (
    <Suspense>
      <LoginContent params={params} />
    </Suspense>
  );
}

async function LoginContent({ params }: ShopParams) {
  const shop = await requireActiveShop((await params).slug);
  return (
    <CustomerPortalShell shop={shop}>
      <div className="rise w-full max-w-md">
        <div className="mb-8 text-center">
          <h1 className="text-[28px] font-semibold tracking-tight">ยินดีต้อนรับกลับมา</h1>
          <p className="mt-2 text-sm text-black/50">เข้าสู่ระบบเพื่อดูเครดิตและฝากเงินเข้าบัญชีของคุณ</p>
        </div>
        <div className="rounded-3xl bg-white p-7 shadow-lift ring-1 ring-black/[0.06]">
          <CustomerLoginForm slug={shop.slug} />
        </div>
        <p className="mt-6 text-center text-sm text-black/50">
          ยังไม่มีบัญชี?{" "}
          <Link
            href={shopRoutes(shop.slug).register}
            className="font-medium text-ink underline decoration-black/20 underline-offset-4 hover:decoration-ink"
          >
            สมัครใช้งาน
          </Link>
        </p>
      </div>
    </CustomerPortalShell>
  );
}
