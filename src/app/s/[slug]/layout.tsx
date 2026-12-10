import Link from "next/link";
import type { ReactNode } from "react";
import { Suspense } from "react";
import { ROUTES } from "@/config/constants";
import { canUseCustomerPortal } from "@/features/auth/services/portal-access.service";
import { BrandMark } from "@/shared/ui/brand";
import { ThemeToggle } from "@/shared/ui/theme-toggle";

type LayoutProps = { children: ReactNode; params: Promise<{ slug: string }> };

export default function ShopLayout({ children, params }: LayoutProps) {
  return (
    <Suspense>
      <Gate params={params}>{children}</Gate>
    </Suspense>
  );
}

async function Gate({ children, params }: LayoutProps) {
  if (await canUseCustomerPortal((await params).slug)) return children;
  return (
    <main className="relative flex flex-1 items-center justify-center px-4 py-10">
      <div className="absolute top-4 right-4">
        <ThemeToggle />
      </div>
      <div className="w-full max-w-sm rounded-3xl bg-white p-8 text-center shadow-lift ring-1 ring-black/[0.06]">
        <div className="flex justify-center">
          <BrandMark size={44} />
        </div>
        <h1 className="mt-4 text-lg font-semibold tracking-tight">หน้านี้ยังไม่เปิดให้ลูกค้า</h1>
        <p className="mt-2 text-sm leading-relaxed text-black/50">เปิดไว้ให้ทีมงานทดสอบเท่านั้น</p>
        <Link
          href={ROUTES.adminLogin}
          className="mt-6 inline-flex h-10 items-center rounded-xl bg-ink px-5 text-sm font-medium text-white hover:opacity-85"
        >
          เข้าสู่ระบบหลังบ้าน
        </Link>
      </div>
    </main>
  );
}
