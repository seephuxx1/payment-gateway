import Link from "next/link";
import { ThemeToggle } from "@/shared/ui/theme-toggle";
import { redirect } from "next/navigation";
import { MERCHANT_SIGNUP_OPEN, ROUTES } from "@/config/constants";
import { MerchantRegisterForm } from "@/features/auth/components/merchant-register-form";
import { BrandMark } from "@/shared/ui/brand";

export default function RegisterPage() {
  if (!MERCHANT_SIGNUP_OPEN) redirect(ROUTES.adminLogin);
  return (
    <main className="relative flex flex-1 items-center justify-center overflow-hidden px-4 py-10">
      <div className="absolute top-4 right-4 z-10">
        <ThemeToggle />
      </div>
      <div aria-hidden className="backdrop-grid pointer-events-none absolute inset-0" />
      <div className="rise relative w-full max-w-md">
        <div className="rounded-3xl bg-white p-8 shadow-lift ring-1 ring-black/[0.06]">
          <div className="mb-7 flex flex-col items-center text-center">
            <BrandMark size={48} />
            <h1 className="mt-4 text-xl font-semibold tracking-tight">สมัครร้านค้า</h1>
            <p className="mt-1 text-sm text-black/50">รับ API key ไปเชื่อมกับเว็บของคุณ และตั้งบัญชีรับเงินเอง</p>
          </div>
          <MerchantRegisterForm />
        </div>
        <p className="mt-6 text-center text-sm text-black/50">
          มีบัญชีร้านค้าอยู่แล้ว?{" "}
          <Link
            href={ROUTES.adminLogin}
            className="font-medium text-ink underline decoration-black/20 underline-offset-4 hover:decoration-ink"
          >
            เข้าสู่ระบบ
          </Link>
        </p>
      </div>
    </main>
  );
}
